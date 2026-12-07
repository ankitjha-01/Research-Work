const E=require('../js/engine.js');const mk=require('./design.js');
const out=[];
for(const a of [3,4,5])for(const b of [3,4,5])for(const c of [4,5,6])for(const e of [2,3])for(const f of [0,1])for(const ids of [10,12])for(const T of [36,38,40]){
 const links=[['Studio','HYD',1,1],['HYD','NAG',a,1],['NAG','BPL',b,1],['BPL','Delhi',6-f,1],['BPL','Jaipur',5-f,1],['BPL','Lucknow',5-f,1],
 ['HYD','BLR',c,1],['BLR','Chennai',e,1],['BLR','Kochi',e+1,1],['BLR','Madurai',e+1,1],['BPL','Chennai',22,1]];
 const cfg=mk({links,tmax:T});cfg.vnfs[1].proc=ids;
 const r=E.runSPR(cfg);if(r.status!=='feasible')continue;
 const kinds=r.trace.map(s=>s.kind).join('');
 if(!(kinds.includes('M1')&&kinds.includes('M2')&&kinds.includes('M3')))continue;
 const ser=E.runSPR(cfg,{m1:false}).status, np=E.runSPR(cfg,{m2:false,m3:false}).status, t=E.runTSA(cfg);
 if(ser==='feasible'||np==='feasible'||t.res.feasible)continue;
 const mfS=E.minFeasible(cfg,c2=>E.runSPR(c2,{m1:false}),1,120), mfP=E.minFeasible(cfg,c2=>E.runSPR(c2,{m2:false,m3:false}),1,120), mf=E.minFeasible(cfg,c2=>E.runSPR(c2),1,120);
 const A=r.trace[0].res;const lateA=r.M.dsts.filter(d=>A.arr[d].t>T).length;
 out.push({a,b,c,e,f,ids,T,mf,mfS,mfP,tsa:t.res.worst,J:r.res.J.toFixed(3),nNew:r.res.nNew,kinds,lateA,margin:Math.min(mfS,mfP)-T});
}
out.sort((x,y)=>y.margin-x.margin||x.nNew-y.nNew);
console.log(out.length);console.log(out.slice(0,25).map(o=>JSON.stringify(o)).join('\n'));
