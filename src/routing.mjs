export const INF=Infinity;
export function validate(nodes, links) {
 if(!Array.isArray(nodes)||!nodes.length||nodes.length>18)throw Error('Use between 1 and 18 routers.');
 if(!Array.isArray(links)||links.length>nodes.length*(nodes.length-1)/2)throw Error('Invalid link list or too many links.');
 const ids=new Set();
 for(const node of nodes){if(!node||typeof node!=='object')throw Error('Invalid router.');const {id,x,y}=node;if(typeof id!=='string'||!/^\w{1,8}$/.test(id)||ids.has(id)||!Number.isFinite(x)||!Number.isFinite(y))throw Error('Invalid or duplicate router ID or coordinates.');ids.add(id);}
 const pairs=new Set();
 for(const e of links){if(!e||typeof e!=='object')throw Error('Invalid link.');const key=[e.a,e.b].sort().join('|');if(!ids.has(e.a)||!ids.has(e.b)||e.a===e.b||!(Number.isInteger(e.weight)&&e.weight>=1&&e.weight<=99)||pairs.has(key)||typeof e.up!=='boolean')throw Error('Invalid or duplicate link: '+key);pairs.add(key);}
 return true;
}
/** Remove one router and its incident links without mutating the old graph. */
export function removeRouter(nodes,links,id){
 validate(nodes,links);
 if(nodes.length===1)throw Error('Keep at least one router.');
 if(!nodes.some(n=>n.id===id))throw Error('Unknown router.');
 return {nodes:nodes.filter(n=>n.id!==id),links:links.filter(e=>e.a!==id&&e.b!==id)};
}
export function neighbors(nodes,links){validate(nodes,links);const g=Object.fromEntries(nodes.map(n=>[n.id,[]]));for(const e of links)if(e.up){g[e.a].push({to:e.b,cost:e.weight});g[e.b].push({to:e.a,cost:e.weight});}for(const list of Object.values(g))list.sort((a,b)=>a.to.localeCompare(b.to));return g;}
export function dijkstra(nodes,links,source){
 const g=neighbors(nodes,links), ids=Object.keys(g);if(!ids.includes(source))throw Error('Unknown source');
 const dist=Object.fromEntries(ids.map(id=>[id,INF])),prev=Object.fromEntries(ids.map(id=>[id,null]));
 const remaining=new Set(ids),steps=[];dist[source]=0;let relaxations=0;
 while(remaining.size){let u=null;for(const candidate of remaining){if(u===null||dist[candidate]<dist[u]||(dist[candidate]===dist[u]&&candidate.localeCompare(u)<0))u=candidate;}if(dist[u]===INF)break;remaining.delete(u);const changes=[];
 for(const edge of g[u])if(remaining.has(edge.to)){relaxations++;const cand=dist[u]+edge.cost;if(cand<dist[edge.to]){dist[edge.to]=cand;prev[edge.to]=u;changes.push(edge.to);}}
 steps.push({settled:u,dist:{...dist},prev:{...prev},visited:ids.filter(i=>!remaining.has(i)),changes,relaxations});}
 return {dist,prev,steps,relaxations};
}
export function pathFromPrev(prev,source,target){if(source===target)return [source];const path=[target],seen=new Set(path);let cur=target;while(cur!==source){cur=prev[cur];if(cur==null||seen.has(cur))return [];seen.add(cur);path.unshift(cur);}return path;}
const clone=(table)=>Object.fromEntries(Object.entries(table).map(([a,row])=>[a,Object.fromEntries(Object.entries(row).map(([b,v])=>[b,{...v}]))]));
export function initialVectors(nodes){const ids=nodes.map(n=>n.id);return Object.fromEntries(ids.map(a=>[a,Object.fromEntries(ids.map(b=>[b,{cost:a===b?0:INF,next:null}]))]));}
/** Synchronous Bellman-Ford message rounds: each router recomputes using neighbors' previous advertisements.
 * Infinity cap prevents endless count-to-infinity: paths at/above cap become unreachable.
 */
export function distanceVector(nodes,links,{initial=null,cap=1000,maxRounds=200,poisonReverse=false}={}){
 const g=neighbors(nodes,links),ids=Object.keys(g);if(!Number.isInteger(cap)||cap<3||cap>10000||!Number.isInteger(maxRounds)||maxRounds<1||maxRounds>200||typeof poisonReverse!=='boolean')throw Error('Invalid DV settings.');if(initial){for(const a of ids)for(const b of ids){const v=initial[a]?.[b];if(!v||!(v.cost===INF||(Number.isInteger(v.cost)&&v.cost>=0))||(v.next!==null&&!ids.includes(v.next))||(a===b&&(v.cost!==0||v.next!==null)))throw Error('Invalid initial vector table.');}}let curr=initial?clone(initial):initialVectors(nodes);const frames=[{round:0,table:clone(curr),changes:0,advertisements:0}];let converged=false, advertisements=0;
 for(let round=1;round<=maxRounds;round++){
  const next=initialVectors(nodes);let changes=0;
  for(const a of ids){advertisements+=g[a].length;
   for(const b of ids)if(a!==b){let best=INF,hop=null;
    for(const e of g[a]){const advertised=curr[e.to][b];if(poisonReverse&&advertised.next===a)continue;const cost=e.cost+advertised.cost;if(cost<best&&cost<cap){best=cost;hop=e.to;}}
    next[a][b]={cost:best,next:hop};if(best!==curr[a][b].cost||hop!==curr[a][b].next)changes++;
   }
  }
  frames.push({round,table:clone(next),changes,advertisements});curr=next;if(changes===0){converged=true;break;}
 }
 return {frames,table:curr,converged,advertisements,rounds:frames.length-1,cap,poisonReverse};
}
export function vectorPath(table,source,target){
 if(source===target)return {path:[source],loop:false};if(table[source]?.[target]?.cost===INF)return {path:[],loop:false};const path=[source];const seen=new Set(path);let cur=source;
 while(cur!==target){cur=table[cur]?.[target]?.next;if(cur==null)return {path:[],loop:false};path.push(cur);if(seen.has(cur))return {path,loop:true};seen.add(cur);}
 return {path,loop:false};
}
/** Trace a currently advertised forwarding path against the active topology.
 * A finite advertisement alone does not establish a working path. */
export function forwardingStatus(table,source,target,links){
 const result=vectorPath(table,source,target);
 if(!result.path.length){
  const unreachable=table[source]?.[target]?.cost===INF;
  return {...result,status:unreachable?'unreachable':'stale',reason:unreachable?'No advertised route':'Next-hop chain is incomplete'};
 }
 let actualCost=0;
 for(let i=1;i<result.path.length;i++){
  const a=result.path[i-1],b=result.path[i];
  const link=links.find(e=>(e.a===a&&e.b===b)||(e.a===b&&e.b===a));
  if(!link||!link.up)return {...result,loop:false,status:'stale',reason:'Forwarding stops at '+a+' → '+b+' ('+(link?'failed':'removed')+' link)'};
  actualCost+=link.weight;
 }
 if(result.loop)return {...result,status:'loop',reason:'Active links form a forwarding loop'};
 if(actualCost!==table[source][target].cost)return {...result,status:'stale',actualCost,reason:'Physical path cost '+actualCost+' differs from advertised cost '+table[source][target].cost};
 return {...result,status:'valid',actualCost,reason:'Physical path cost '+actualCost};
}
/** Identical warm-start line failure under two advertisement policies. */
export function compareFailurePolicies(){
 return [false,true].map(poisonReverse=>{
  const {nodes,links}=preset('triangle'),cap=12,options={cap,poisonReverse};
  const before=distanceVector(nodes,links,options);links[1].up=false;
  const after=distanceVector(nodes,links,{...options,initial:before.table});
  return {poisonReverse,rounds:after.rounds,converged:after.converged,loopRounds:after.frames.filter(f=>f.round>0&&vectorPath(f.table,'A','C').loop).length,advertisements:after.advertisements};
 });
}
// Connectivity: SNDlib polska (2005). Layout is schematic; all costs are one hop.
// Short labels: GDA Gdansk, BYD Bydgoszcz, KOL Kolobrzeg, KAT Katowice,
// KRA Krakow, BIA Bialystok, LOD Lodz, POZ Poznan, RZE Rzeszow,
// SZC Szczecin, WAR Warsaw, WRO Wroclaw.
export const presets={
 polska:{name:'Polska · historical benchmark',
   nodes:[['GDA',350,55],['KOL',175,55],['SZC',65,120],['POZ',190,195],['WAR',535,215],['BIA',680,140],['WRO',210,290],['LOD',390,245],['KAT',345,345],['KRA',450,385],['RZE',610,370],['BYD',300,145]].map(([id,x,y])=>({id,x,y})),
   links:[['GDA','WAR'],['GDA','KOL'],['BYD','KOL'],['BYD','POZ'],['BYD','WAR'],['KOL','SZC'],['KAT','KRA'],['KAT','LOD'],['KAT','WRO'],['KRA','RZE'],['KRA','WAR'],['BIA','RZE'],['BIA','WAR'],['LOD','WAR'],['LOD','WRO'],['POZ','SZC'],['POZ','WRO'],['GDA','BIA']].map(([a,b])=>[a,b,1])},
 metro:{name:'Metro backbone',nodes:[{id:'A',x:100,y:220},{id:'B',x:260,y:95},{id:'C',x:270,y:350},{id:'D',x:455,y:110},{id:'E',x:460,y:335},{id:'F',x:655,y:220}],links:[['A','B',3],['A','C',5],['B','C',2],['B','D',4],['C','E',2],['D','E',3],['D','F',5],['E','F',2],['C','D',7]]},
 line:{name:'Five-hop corridor',nodes:[{id:'A',x:95,y:220},{id:'B',x:240,y:150},{id:'C',x:385,y:220},{id:'D',x:530,y:150},{id:'E',x:675,y:220}],links:[['A','B',2],['B','C',2],['C','D',2],['D','E',2]]},
 triangle:{name:'Count-to-infinity lab',nodes:[{id:'A',x:170,y:220},{id:'B',x:390,y:120},{id:'C',x:610,y:220}],links:[['A','B',1],['B','C',1]]},
 mesh:{name:'Campus mesh',nodes:[{id:'A',x:120,y:110},{id:'B',x:120,y:335},{id:'C',x:365,y:110},{id:'D',x:365,y:335},{id:'E',x:630,y:110},{id:'F',x:630,y:335}],links:[['A','B',5],['A','C',2],['B','D',1],['A','D',7],['C','D',2],['C','E',4],['D','F',3],['D','E',5],['E','F',1]]}
};
export function preset(key){const p=presets[key];return {nodes:p.nodes.map(n=>({...n})),links:p.links.map(([a,b,weight])=>({a,b,weight,up:true}))};}

/** Restore only the topology and controls of an exported experiment. Derived
 * route tables and any historical advertisements are deliberately recomputed. */
export function importExperiment(text){
 if(typeof text!=='string'||text.length>8_000_000)throw Error('Choose an experiment JSON file up to 8 MB.');
 let input;try{input=JSON.parse(text)}catch{throw Error('Invalid JSON.')}
 if(!input||input.schema!=='routescope.experiment.v1')throw Error('Unsupported experiment schema.');
 const {topology,source,dest,mode,cap,poisonReverse}=input;
 if(!topology||!Array.isArray(topology.nodes)||topology.nodes.length<1||topology.nodes.length>18||!Array.isArray(topology.links)||topology.links.length>153)throw Error('Missing or oversized topology.');
 if(topology.nodes.some(n=>!n||typeof n!=='object'||!Number.isFinite(n.x)||!Number.isFinite(n.y)||n.x<0||n.x>760||n.y<0||n.y>440)||topology.links.some(e=>!e||typeof e!=='object'))throw Error('Invalid router coordinates or link.');
 const nodes=topology.nodes.map(({id,x,y})=>({id,x,y}));
 const links=topology.links.map(({a,b,weight,up})=>({a,b,weight,up}));
 validate(nodes,links);
 if(!nodes.some(n=>n.id===source)||!nodes.some(n=>n.id===dest)||!['ls','dv'].includes(mode)||!Number.isInteger(cap)||cap<3||cap>10000||typeof poisonReverse!=='boolean')throw Error('Invalid source, destination or simulator settings.');
 return {topology:{nodes,links},source,dest,mode,cap,poisonReverse};
}
