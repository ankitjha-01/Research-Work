const E=require('../js/engine.js');
const mk=(tmax)=>({nodes:[{name:'s',short:'s',cap:0,x:0,y:0},{name:'A',short:'A',cap:30,x:0,y:0},{name:'d1',short:'d1',cap:0,x:0,y:0},{name:'d2',short:'d2',cap:0,x:0,y:0}],
 links:[{a:0,b:1,delay:1,bw:1},{a:1,b:2,delay:1,bw:1},{a:1,b:3,delay:1,bw:1}],src:0,dsts:[2,3],
 vnfs:[{name:'X',level:1,proc:10,dem:5,setup:5},{name:'Y',level:1,proc:10,dem:5,setup:5},{name:'Z',level:1,proc:10,dem:5,setup:5}],
 pre:[[0,1],[1,1],[2,1]],trep:1,tint:1,tcp:1,tmax,omega:.5,theta:.5});
for(const tmax of [40,25,20]){
 const r=E.runSPR(mk(tmax));
 console.log('tmax',tmax,'status',r.status);
 r.trace.forEach(s=>console.log('  ',s.kind,s.move?s.move.text:s.text,'| worst',s.res.worst,'late',s.res.lateSum));
}
// hand-built 3-branch plan, evaluated by the same evaluator

console.log('exports',Object.keys(E).join());
const r3=E.runSPR(mk(20));const M=r3.M,H=r3.H;
const p=JSON.parse(JSON.stringify(r3.plan));
for(const g in p.seg)p.seg[g].forEach((rec,i)=>{if(rec.mode==='par'){const xs=rec.branches.flat();rec.branches=xs.map(x=>[x]);}});
const res=E.evaluate(M,E.compile(M,H,p));
console.log('hand-built 3-branch plan: worst',Math.max(...M.dsts.map(d=>res.arr[d].t)),'deadline',M.tmax);
