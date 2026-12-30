import test from 'node:test';import assert from 'node:assert/strict';import {preset,dijkstra,distanceVector,pathFromPrev,vectorPath,forwardingStatus,compareFailurePolicies,validate,removeRouter,INF} from '../src/routing.mjs';
test('metro shortest route is A-C-E-F, weight 9',()=>{const {nodes,links}=preset('metro'),r=dijkstra(nodes,links,'A');assert.equal(r.dist.F,9);assert.equal(pathFromPrev(r.prev,'A','F').at(-1),'F');assert.equal(r.steps.length,6);});
test('Dijkstra and distance-vector agree on every preset and every source',()=>{for(const key of ['metro','line','triangle','mesh','polska']){const {nodes,links}=preset(key),v=distanceVector(nodes,links);assert.ok(v.converged);for(const n of nodes){const l=dijkstra(nodes,links,n.id);for(const m of nodes)assert.equal(v.table[n.id][m.id].cost,l.dist[m.id],key+' '+n.id+' '+m.id);}}});
test('disconnected route is unreachable',()=>{const {nodes,links}=preset('line');links[2].up=false;assert.equal(dijkstra(nodes,links,'A').dist.E,INF);const v=distanceVector(nodes,links);assert.equal(v.table.A.E.cost,INF);assert.deepEqual(vectorPath(v.table,'A','E').path,[]);});
test('warm-start failure demonstrates transient routing loop and stabilizes at cap',()=>{const {nodes,links}=preset('triangle');const before=distanceVector(nodes,links,{cap:12});links[1].up=false;const v=distanceVector(nodes,links,{initial:before.table,cap:12});assert.ok(v.converged);assert.ok(v.frames.some(f=>vectorPath(f.table,'A','C').loop));assert.equal(v.table.A.C.cost,INF);});
test('restoring link recovers optimal route',()=>{const {nodes,links}=preset('triangle');links[1].up=false;const before=distanceVector(nodes,links,{cap:12});links[1].up=true;const v=distanceVector(nodes,links,{initial:before.table,cap:12});assert.ok(v.converged);assert.equal(v.table.A.C.cost,2);assert.deepEqual(vectorPath(v.table,'A','C').path,['A','B','C']);});
test('invalid link and source rejected',()=>{const {nodes,links}=preset('line');assert.throws(()=>dijkstra(nodes,links,'Z'));assert.throws(()=>validate(nodes,[...links,{...links[0]}]));assert.throws(()=>validate(nodes,[{a:'A',b:'B',weight:0,up:true}]));});
test('40 seeded weighted graphs match all-pair costs under normal infinity cap',()=>{let seed=1947;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<40;i++){const size=2+Math.floor(rand()*7),nodes=Array.from({length:size},(_,j)=>({id:'N'+j,x:j*30,y:j*20})),links=[];for(let a=0;a<size;a++)for(let b=a+1;b<size;b++)if(rand()<.4)links.push({a:nodes[a].id,b:nodes[b].id,weight:1+Math.floor(rand()*19),up:rand()>.15});const v=distanceVector(nodes,links);assert.ok(v.converged);for(const a of nodes){const l=dijkstra(nodes,links,a.id);for(const b of nodes)assert.equal(v.table[a.id][b.id].cost,l.dist[b.id]);}}});

test('matched poison-reverse comparison suppresses the two-router count-to-infinity loop',()=>{
 const [plain,poison]=compareFailurePolicies();assert.deepEqual(plain,{poisonReverse:false,rounds:12,converged:true,loopRounds:9,advertisements:24});assert.deepEqual(poison,{poisonReverse:true,rounds:3,converged:true,loopRounds:0,advertisements:6});
});
test('poison reverse preserves cold-start shortest costs across every preset',()=>{
 for(const key of ['metro','line','triangle','mesh','polska']){const {nodes,links}=preset(key),r=distanceVector(nodes,links,{poisonReverse:true});assert.ok(r.converged);for(const a of nodes)for(const b of nodes){assert.equal(r.table[a.id][b.id].cost,dijkstra(nodes,links,a.id).dist[b.id]);assert.equal(forwardingStatus(r.table,a.id,b.id,links).status,'valid');}}
});
test('stale finite advertisements cannot be mistaken for working paths',()=>{
 const {nodes,links}=preset('triangle'),r=distanceVector(nodes,links);assert.equal(forwardingStatus(r.table,'A','C',links).status,'valid');
 links[1].up=false;assert.equal(forwardingStatus(r.table,'A','C',links).status,'stale');
 links[1].up=true;links[1].weight=2;assert.equal(forwardingStatus(r.table,'A','C',links).status,'stale');
});
test('invalid DV parameters and seed tables rejected; capped trace remains nonconverged',()=>{
 const {nodes,links}=preset('triangle');assert.throws(()=>distanceVector(nodes,links,{cap:1}));assert.throws(()=>distanceVector(nodes,links,{maxRounds:0}));assert.throws(()=>distanceVector(nodes,links,{initial:{}}));assert.equal(distanceVector(nodes,links,{maxRounds:1}).converged,false);
});

test('import experiment restores settings and normalizes topology without trusting derived tables',async()=>{
 const {importExperiment,preset}=await import('../src/routing.mjs');
 const topology=preset('triangle');topology.links[1].up=false;
 const report={schema:'routescope.experiment.v1',topology,source:'A',dest:'C',mode:'dv',cap:12,poisonReverse:true,distanceVector:{evil:42}};
 assert.deepEqual(importExperiment(JSON.stringify(report)),{topology,source:'A',dest:'C',mode:'dv',cap:12,poisonReverse:true});
 for(const bad of [{...report,source:'unknown'},{...report,topology:{nodes:[null],links:[]}},{...report,topology:{nodes:topology.nodes,links:[{...topology.links[0],weight:0}]}},{...report,cap:2},{...report,mode:'broken'}])assert.throws(()=>importExperiment(JSON.stringify(bad)));
 assert.throws(()=>importExperiment('{'));
});

test('reject non-array, missing, null and oversized topologies before traversal',()=>{
 const {nodes,links}=preset('triangle');
 for(const malformed of [null,{},[null],[...links,...links]])assert.throws(()=>validate(nodes,malformed));
 assert.throws(()=>validate([null],[]));
});

test('router removal removes incident links and cold routing recomputes without mutating input',()=>{
 const {nodes,links}=preset('line'),revised=removeRouter(nodes,links,'C');
 assert.equal(revised.nodes.length,4);assert.equal(revised.links.length,2);
 assert.equal(nodes.length,5);assert.equal(links.length,4);
 assert.equal(dijkstra(revised.nodes,revised.links,'A').dist.E,INF);
 assert.equal(distanceVector(revised.nodes,revised.links).table.A.E.cost,INF);
 assert.throws(()=>removeRouter(nodes,links,'Z'),/Unknown router/);
 assert.throws(()=>removeRouter([nodes[0]],[],'A'),/at least one/);
});

test('physical failure takes priority over an advertised cycle; active loops still diagnosed',()=>{
 const {nodes,links}=preset('triangle'),before=distanceVector(nodes,links,{cap:12});
 links[1].up=false;
 const warm=distanceVector(nodes,links,{initial:before.table,cap:12});
 const loop=warm.frames.find(f=>vectorPath(f.table,'A','C').loop).table;
 assert.equal(forwardingStatus(loop,'A','C',links).status,'loop');
 links[0].up=false;
 const blocked=forwardingStatus(loop,'A','C',links);
 assert.equal(blocked.status,'stale');assert.equal(blocked.loop,false);
 assert.match(blocked.reason,/A → B.*failed/);
 const removed=forwardingStatus(loop,'A','C',[]);
 assert.match(removed.reason,/removed/);
 links[0].up=true;links[1].up=true;links[1].weight=5;
 const mismatch=forwardingStatus(before.table,'A','C',links);
 assert.equal(mismatch.actualCost,6);assert.equal(mismatch.status,'stale');
 assert.match(mismatch.reason,/Physical path cost 6 differs from advertised cost 2/);
});
