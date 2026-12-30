import {indexShortestRoutes} from './src/alternatives.mjs';
import {preset,validate,dijkstra,distanceVector,pathFromPrev,forwardingStatus,compareFailurePolicies,importExperiment,removeRouter,INF} from './src/routing.mjs';
const $=id=>document.getElementById(id),svgNS='http://www.w3.org/2000/svg';
const svg=(tag,attrs,text)=>{const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs||{}))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;};
const cost=c=>c===INF?'∞':String(c);let topology=preset('metro'),source='A',dest='F',mode='ls',selected=0,ls,dv,cap=1000,frame=0,timer=null,drag=null,context='Initial topology';
function options(select,arr,value){select.replaceChildren(...arr.map(([id,label])=>{const o=document.createElement('option');o.value=id;o.textContent=label;return o;}));select.value=value;if(!select.value&&select.options.length)select.selectedIndex=0;}
function controls(){const ids=topology.nodes.map(n=>[n.id,n.id]);options($('source'),ids,source);source=$('source').value;options($('dest'),ids,dest);dest=$('dest').value;options($('new-a'),ids,source);options($('new-b'),ids,dest);options($('link-select'),topology.links.map((e,i)=>[String(i),e.a+' ↔ '+e.b+(e.up?'':' [DOWN]')]),String(selected));selected=Number($('link-select').value);const prior=$('remove-router-select').value;options($('remove-router-select'),ids,prior||ids.at(-1)?.[0]);$('remove-router').disabled=ids.length===1;linkControls();}
function linkControls(){const e=topology.links[selected];$('weight').value=e?.weight??1;$('toggle-link').textContent=e?.up?'FAIL LINK':'RESTORE LINK';for(const id of ['apply-weight','toggle-link','remove-link'])$(id).disabled=!e;}
let importGeneration=0,importPending=false;
function cancelImport(){
 if(!importPending)return;
 importPending=false;importGeneration++;$('import-status').textContent='Import cancelled because the experiment changed.';
}
function stop(){if(timer)clearInterval(timer);timer=null;$('play').textContent='▶ PLAY';}
function recompute({warm=false,description='Recomputed topology',end=true}={}){cancelImport();stop();$('policy-comparison').hidden=true;validate(topology.nodes,topology.links);const initial=warm&&$('warm').checked&&dv?dv.table:null;ls=dijkstra(topology.nodes,topology.links,source);dv=distanceVector(topology.nodes,topology.links,{initial,cap,maxRounds:200,poisonReverse:$('poison').checked});context=description;frame=end?timelineLength()-1:0;$('scrub').max=timelineLength()-1;render();}
function timelineLength(){return mode==='ls'?ls.steps.length+1:dv.frames.length;}
function viewState(){if(mode==='ls'){const f=ls.steps[frame-1];return {path:f?pathFromPrev(f.prev,source,dest):source===dest?[source]:[],value:f?.dist[dest]??(source===dest?0:INF),visited:f?.visited??[],active:f?.settled,loop:false,estimate:f?'Settled '+f.settled+' · '+f.changes.length+' improvements':'Initialize source to 0, all other costs ∞'};}const f=dv.frames[frame],p=forwardingStatus(f.table,source,dest,topology.links);return {...p,value:f.table[source][dest].cost,visited:[],active:null,estimate:frame===0?'Initial advertisements; may include stale routes':f.changes+' changed table entries · '+f.advertisements+' total directed advertisements'};}
function linePathContains(path,a,b){return path.some((id,i)=>i&&((id===a&&path[i-1]===b)||(id===b&&path[i-1]===a)));}
function renderGraph(){const state=viewState(),focused=document.activeElement?.getAttribute('data-link-index');$('edges').replaceChildren();$('nodes').replaceChildren();const positions=Object.fromEntries(topology.nodes.map(n=>[n.id,n]));topology.links.forEach((e,i)=>{const a=positions[e.a],b=positions[e.b];const group=svg('g');const highlight=linePathContains(state.path,e.a,e.b);const line=svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:['edge',!e.up?'off':'',highlight?'path':'',highlight&&state.loop?'loop':'',i===selected?'selected':''].join(' ')});const hit=svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:'hit',tabindex:0,role:'button','data-link-index':i,'aria-pressed':i===selected,'aria-label':'Link '+e.a+' to '+e.b+' cost '+e.weight+(e.up?' active':' failed')});const choose=()=>{selected=i;$('link-select').value=String(i);linkControls();renderGraph();$('edges').querySelector('[data-link-index="'+i+'"]').focus();};hit.addEventListener('click',choose);hit.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();choose();}});const x=(a.x+b.x)/2,y=(a.y+b.y)/2;group.append(line,hit,svg('rect',{x:x-14,y:y-10,width:28,height:20,class:'weight-bg'}),svg('text',{x,y,class:'weight-text'},e.up?e.weight:'×'));$('edges').append(group);});
 for(const n of topology.nodes){const g=svg('g',{class:['router',state.visited.includes(n.id)?'visited':'',state.active===n.id?'active':'',state.path.includes(n.id)?'onroute':''].join(' '),transform:'translate('+n.x+' '+n.y+')','aria-label':'Router '+n.id});g.append(svg('circle',{r:24}),svg('text',{x:0,y:0},n.id));if(n.id===source||n.id===dest)g.append(svg('text',{x:0,y:40,class:'desc'},n.id===source?'SOURCE':'DEST'));g.addEventListener('pointerdown',ev=>{ev.preventDefault();drag=n.id;$('graph').setPointerCapture(ev.pointerId);});$('nodes').append(g);}
 if(focused!==null&&focused!==undefined)$('edges').querySelector('[data-link-index="'+focused+'"]').focus();
}
function renderChart(){const chart=$('chart');chart.replaceChildren();const data=dv.frames.slice(1).map(f=>f.changes),w=460,h=230,left=40,right=12,top=20,bottom=35,plotW=w-left-right,plotH=h-top-bottom,max=Math.max(1,...data);for(let i=0;i<=4;i++){const y=top+plotH-i*plotH/4;chart.append(svg('line',{x1:left,y1:y,x2:w-right,y2:y,stroke:'#d5cbb8','stroke-dasharray':'3 3'}),svg('text',{x:left-5,y:y+3,'text-anchor':'end',fill:'#756c5c','font-size':9},Math.round(max*i/4)));}const step=plotW/Math.max(1,data.length);for(let i=0;i<data.length;i++){const height=data[i]/max*plotH;chart.append(svg('rect',{x:left+i*step+Math.min(2,step/8),y:top+plotH-height,width:Math.max(.35,step-Math.min(4,step/4)),height:Math.max(.6,height),fill:mode==='dv'&&frame===i+1?'#b84719':'#788e81'}));}chart.append(svg('text',{x:left,y:h-12,fill:'#756c5c','font-size':10},'Round 1'),svg('text',{x:w-right,y:h-12,'text-anchor':'end',fill:'#756c5c','font-size':10},'Round '+dv.rounds));$('chart-caption').textContent='Synchronous rounds until no changes, or 200 rounds maximum. Each bar counts changed destination entries across routers.';}
function renderTelemetry(){let table=dv.frames[mode==='dv'?frame:dv.frames.length-1].table;const rows=topology.nodes.map(n=>{const tr=document.createElement('tr'),l=ls.dist[n.id],v=table[source][n.id];const f=forwardingStatus(table,source,n.id,topology.links);for(const txt of [n.id,cost(l),cost(v.cost),v.next??'—',l===v.cost?'MATCH':'DIFFER',f.status.toUpperCase()]){const td=document.createElement('td');td.textContent=txt;if(['DIFFER','LOOP','STALE'].includes(txt))td.className='mismatch';tr.append(td);}return tr;});$('routing-table').replaceChildren(...rows);$('snapshot-label').textContent=mode==='dv'?'CURRENT DV ROUND VS FINAL LS':'FINAL COST COMPARISON';$('table-source').textContent=source;$('ls-cost').textContent=cost(ls.dist[dest]);$('dv-cost').textContent=cost(dv.table[source][dest].cost);$('ls-work').textContent=ls.relaxations+' relaxations / '+ls.steps.length+' settled';$('dv-work').textContent=dv.advertisements+' directed advertisements';$('dv-rounds').textContent=String(dv.rounds);$('dv-state').textContent=dv.converged?'Converged (stable round)':'Stopped at round limit';$('agreement').textContent=topology.nodes.filter(n=>ls.dist[n.id]===dv.table[source][n.id].cost).length+'/'+topology.nodes.length;renderChart();}
// Cache by the shortest-path computation and endpoint, not by playback frame.
let altOwner, altDest, altIndex, altOrdinal = 1;
function showAlternative() {
 const path = altIndex.total ? altIndex.routeAt(altOrdinal) : null;
 $('alt-number').value = path ? String(altOrdinal) : '';
 $('alt-result').textContent = !path ? 'No active route.' :
   'Route '+altOrdinal+' of '+altIndex.total+': '+path.routers.join(' → ')+
   (path.costs.length ? ' · Link costs: '+path.costs.join(' + ')+' = '+altIndex.cost : ' · Same router, cost 0.');
}
function updateAlternatives() {
 if(altOwner===ls && altDest===dest) return;
 altOwner=ls; altDest=dest; altOrdinal=1;
 altIndex=indexShortestRoutes(topology.nodes,topology.links,source,dest);
 const {total,firstHops}=altIndex;
 $('alt-summary').textContent=source+' → '+dest+': '+total+' shortest '+(total===1?'route':'routes')+
   (total?' at cost '+altIndex.cost:'')+'.';
 $('alt-hops').textContent=firstHops.length?'First hops (route count): '+firstHops.map(h=>h.router+' ('+h.routes+')').join(', ')+'.':'';
 $('alt-number').max=String(Math.max(1,total));
 $('alt-number').disabled=$('alt-go').disabled=total<2;
 showAlternative();
}
function selectAlternative() {
 const n=$('alt-number').valueAsNumber;
 if(!Number.isInteger(n)||n<1||n>altIndex.total) {
   $('alt-result').textContent='Enter a whole route number from 1 to '+altIndex.total+'.';
   return;
 }
 altOrdinal=n;showAlternative();
}
$('alt-go').addEventListener('click',selectAlternative);
$('alt-number').addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();selectAlternative();}});
function render(){updateAlternatives();const s=viewState();renderGraph();$('topology-summary').textContent=topology.nodes.length+' routers / '+topology.links.filter(e=>e.up).length+' active links';$('round-label').textContent=mode==='ls'?'SETTLED '+frame:'DV ROUND '+frame;$('route-text').textContent=s.path.length?s.path.join(' → '):'No route yet';$('cost').textContent=cost(s.value);$('route-state').textContent=s.loop?'LOOP':s.status==='stale'?'STALE ROUTE':s.path.length?(mode==='ls'&&frame<timelineLength()-1&&!s.visited.includes(dest)?'TENTATIVE':'PATH FOUND'):frame===timelineLength()-1?(mode==='dv'&&!dv.converged?'NOT CONVERGED':'UNREACHABLE'):'DISCOVERING';$('frame-label').textContent=frame+'/'+(timelineLength()-1);$('scrub').value=frame;$('scrub').max=timelineLength()-1;$('event-text').textContent=context+' · '+s.estimate+(s.reason?' · '+s.reason:'')+(s.loop?' · Forwarding loop!':'');$('prev').disabled=frame===0;$('next').disabled=frame===timelineLength()-1;renderTelemetry();}
$('import').addEventListener('change',async()=>{const file=$('import').files[0];if(!file)return;const generation=++importGeneration;importPending=true;$('import').value='';$('import-status').textContent='Reading experiment...';try{
 if(file.size>8_000_000)throw Error('Choose an experiment JSON file up to 8 MB.');
 const raw=await file.text();if(generation!==importGeneration)return;const result=importExperiment(raw);importPending=false;
 ({topology,source,dest,mode,cap}=result);selected=0;$('mode').value=mode;$('cap').value=cap;$('poison').checked=result.poisonReverse;
 controls();recompute({description:'Restored topology from JSON; historical advertisements recomputed cold'});$('import-status').textContent='Topology restored (cold recomputation).';$('error').textContent='';
 }catch(e){if(generation===importGeneration){importPending=false;$('import-status').textContent='Import rejected: '+e.message;}}
});
function step(value){frame=Math.min(timelineLength()-1,Math.max(0,value));render();}
function safe(fn){try{fn();$('error').textContent='';}catch(e){$('error').textContent=e.message;}}
function edit(fn,desc){safe(()=>{const backup=JSON.parse(JSON.stringify(topology)),priorSelected=selected;try{fn();validate(topology.nodes,topology.links);}catch(e){topology=backup;selected=priorSelected;throw e;}controls();recompute({warm:true,description:desc,end:false});});}
$('preset').addEventListener('change',()=>{load($('preset').value);});function load(key){$('error').textContent='';$('import-status').textContent='Restores topology and settings only; derived routes are recalculated from scratch.';topology=preset(key);source=topology.nodes[0].id;dest=topology.nodes.at(-1).id;selected=0;cap=key==='triangle'?12:1000;$('cap').value=cap;controls();recompute({description:'Loaded preset'});}
$('reset').addEventListener('click',()=>load($('preset').value));$('source').addEventListener('change',()=>{cancelImport();source=$('source').value;controls();stop();ls=dijkstra(topology.nodes,topology.links,source);if(mode==='ls')frame=ls.steps.length;render();});$('dest').addEventListener('change',()=>{cancelImport();dest=$('dest').value;render();});$('mode').addEventListener('change',()=>{cancelImport();stop();mode=$('mode').value;frame=timelineLength()-1;render();});
$('link-select').addEventListener('change',()=>{selected=Number($('link-select').value);linkControls();renderGraph();});$('apply-weight').addEventListener('click',()=>edit(()=>{topology.links[selected].weight=Number($('weight').value);},'Link weight changed'));$('toggle-link').addEventListener('click',()=>edit(()=>{topology.links[selected].up=!topology.links[selected].up;},'Link state changed'));$('remove-link').addEventListener('click',()=>edit(()=>{topology.links.splice(selected,1);selected=0;},'Link removed'));
$('add-router').addEventListener('click',()=>safe(()=>{const id=$('router-id').value.trim(),next={id,x:80+(topology.nodes.length%5)*145,y:60+Math.floor(topology.nodes.length/5)*100};validate([...topology.nodes,next],topology.links);topology.nodes.push(next);$('router-id').value='';controls();recompute({description:'Router added (cold restart)',end:false});}));
$('remove-router').addEventListener('click',()=>safe(()=>{
 const id=$('remove-router-select').value,next=removeRouter(topology.nodes,topology.links,id),oldSource=source,oldDest=dest;
 topology=next;selected=0;drag=null;
 if(source===id)source=next.nodes[0].id;
 if(dest===id)dest=next.nodes.at(-1).id;
 if((oldSource===id||oldDest===id)&&source===dest&&next.nodes.length>1){if(oldDest===id)dest=next.nodes.find(n=>n.id!==source).id;else source=next.nodes.find(n=>n.id!==dest).id}
 controls();recompute({description:'Router '+id+' and its incident links removed (cold restart)',end:false});
}));
$('add-link').addEventListener('click',()=>edit(()=>{topology.links.push({a:$('new-a').value,b:$('new-b').value,weight:Number($('new-weight').value),up:true});selected=topology.links.length-1;},'Link added'));
$('apply-cap').addEventListener('click',()=>safe(()=>{const n=Number($('cap').value);if(!Number.isInteger(n)||n<3||n>10000)throw Error('Infinity cap must be integer from 3 to 10000.');cap=n;recompute({description:'Infinity cap changed',end:false});}));
$('poison').addEventListener('change',()=>recompute({description:'Advertisement policy changed (cold restart)',end:false}));
$('loop-lab').addEventListener('click',()=>{$('preset').value='triangle';load('triangle');$('mode').value=mode='dv';$('warm').checked=true;topology.links[1].up=false;selected=1;controls();recompute({warm:true,description:'B–C failed; follow stale routes to C',end:false});step(1);const comparison=compareFailurePolicies();$('policy-comparison').hidden=false;for(const row of comparison){const cell=$(row.poisonReverse?'poison-result':'plain-result');cell.textContent=row.rounds+' rounds / '+row.loopRounds+' loop rounds / '+row.advertisements+' vectors';}});
for(const [id,f] of [['start',()=>0],['prev',()=>frame-1],['next',()=>frame+1],['finish',()=>timelineLength()-1]])$(id).addEventListener('click',()=>{stop();step(f());});$('scrub').addEventListener('input',()=>{stop();step(Number($('scrub').value));});$('play').addEventListener('click',()=>{if(timer){stop();return;}if(frame===timelineLength()-1)step(0);timer=setInterval(()=>{if(frame===timelineLength()-1)stop();else step(frame+1);},500);$('play').textContent='Ⅱ PAUSE';});
$('graph').addEventListener('pointermove',ev=>{if(!drag)return;cancelImport();const point=$('graph').createSVGPoint();point.x=ev.clientX;point.y=ev.clientY;const p=point.matrixTransform($('graph').getScreenCTM().inverse());const n=topology.nodes.find(n=>n.id===drag);n.x=Math.min(724,Math.max(36,p.x));n.y=Math.min(400,Math.max(36,p.y));renderGraph();});for(const e of ['pointerup','pointercancel'])$('graph').addEventListener(e,()=>{drag=null;});
$('export').addEventListener('click',()=>{const report={schema:'routescope.experiment.v1',topology,source,dest,mode,frame,cap,context,poisonReverse:dv.poisonReverse,shortestRoutes:{cost:altIndex.cost,total:altIndex.total,firstHops:altIndex.firstHops,inspected:altIndex.total?{ordinal:altOrdinal,...altIndex.routeAt(altOrdinal)}:null},linkState:{dist:ls.dist,relaxations:ls.relaxations,steps:ls.steps},distanceVector:dv};const b=new Blob([JSON.stringify(report,(_k,v)=>v===INF?'Infinity':v,2)+'\n'],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='routescope-experiment.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
controls();recompute();
