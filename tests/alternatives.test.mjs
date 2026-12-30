import test from 'node:test';
import assert from 'node:assert/strict';
import {indexShortestRoutes} from '../src/alternatives.mjs';
import {preset} from '../src/routing.mjs';

// Independent DFS over all simple active paths. Deliberately does not use
// distances, routing tables or the ordering from the production implementation.
function oracle(links,source,target) {
 let minimum=Infinity, paths=[];
 function visit(at, seen, sum) {
   if(at===target) {
     if(sum<minimum) {minimum=sum;paths=[];}
     if(sum===minimum) paths.push(seen.join('|'));
     return;
   }
   for(const e of links.filter(e=>e.up && (e.a===at||e.b===at))) {
     const to=e.a===at?e.b:e.a;
     if(!seen.includes(to)) visit(to,[...seen,to],sum+e.weight);
   }
 }
 visit(source,[source],0);return {minimum,paths};
}
test('all Polska pairs match an independent enumeration, including exact first hops and weights',()=>{
 const {nodes,links}=preset('polska');assert.equal(nodes.length,12);assert.equal(links.length,18);
 for(const {id:a} of nodes) for(const {id:b} of nodes) {
   const index=indexShortestRoutes(nodes,links,a,b), expected=oracle(links,a,b);
   assert.equal(index.total,expected.paths.length);assert.equal(index.cost,expected.minimum);
   const actual=[], hist=new Map();
   for(let i=1;i<=index.total;i++) {
     const {routers,costs}=index.routeAt(i);actual.push(routers.join('|'));
     assert.equal(costs.reduce((s,c)=>s+c,0),index.cost);
     if(routers[1]) hist.set(routers[1],(hist.get(routers[1])||0)+1);
   }
   assert.deepEqual(actual.sort(),expected.paths.sort());
   assert.deepEqual(index.firstHops.map(({router,routes})=>[router,routes]),[...hist]);
 }
});
test('random access indexes the full 65,536-route weighted DAG, not just a limited preview',()=>{
 const nodes=Array.from({length:18},(_,i)=>({id:'R'+String(i).padStart(2,'0'),x:i,y:0}));
 const links=nodes.flatMap(({id:a},i)=>nodes.slice(i+1).map(({id:b},j)=>({a,b,weight:j+1,up:true})));
 const index=indexShortestRoutes(nodes,links,'R00','R17');
 assert.equal(index.total,65536);assert.equal(index.cost,17);
 assert.equal(index.firstHops[0].routes,32768);assert.equal(index.firstHops.at(-1).routes,1);
 assert.deepEqual(index.routeAt(1).routers,nodes.map(n=>n.id));
 assert.equal(index.routeAt(32769).routers[1],'R02');
 assert.deepEqual(index.routeAt(65536),{routers:['R00','R17'],costs:[17]});
 for(const n of [0,-1,1.1,65537,Infinity,NaN]) assert.throws(()=>index.routeAt(n),RangeError);
});
test('failed, isolated and local endpoints are distinguished, and disabled shortcuts do not count',()=>{
 const {nodes,links}=preset('triangle');links[1].up=false;
 const no=indexShortestRoutes(nodes,links,'A','C');assert.equal(no.total,0);assert.equal(no.cost,Infinity);
 assert.deepEqual(no.firstHops,[]);assert.throws(()=>no.routeAt(1));
 const self=indexShortestRoutes(nodes,links,'C','C');assert.deepEqual(self.routeAt(1),{routers:['C'],costs:[]});
 assert.equal(self.total,1);assert.deepEqual(self.firstHops,[]);
 assert.throws(()=>indexShortestRoutes(nodes,links,'absent','A'));
});
test('same first hop can lead to multiple shortest branches, independent of link order',()=>{
 const nodes=['A','B','C','D','E'].map((id,x)=>({id,x,y:0}));
 const links=['AB','BC','BD','CE','DE'].map(([a,b])=>({a,b,weight:1,up:true}));
 const index=indexShortestRoutes(nodes,links.reverse(),'A','E');
 assert.deepEqual(index.firstHops,[{router:'B',routes:2}]);
 assert.deepEqual(index.routeAt(1).routers,['A','B','C','E']);assert.deepEqual(index.routeAt(2).routers,['A','B','D','E']);
});
