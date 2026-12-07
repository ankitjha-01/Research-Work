const E=require('../js/engine.js');
function mk(p){
 const N=[['Studio',0,170,400],['HYD',p.capH,350,400],['NAG',0,350,290],['BPL',0,320,185],['BLR',20,320,515],['MUM',p.capM,170,290],
 ['dest1',0,320,55],['dest2',0,170,100],['dest3',0,475,100],['dest4',0,480,580],['dest5',0,170,615],['dest6',0,325,640],['dest7',0,40,230],['dest8',0,40,350]];
 const nodes=N.map(([s,cap,x,y])=>({name:s,short:s,cap,x,y}));const id=Object.fromEntries(N.map((n,i)=>[n[0],i]));
 const L=[['Studio','HYD',1],['HYD','NAG',p.hn],['NAG','BPL',p.nb],['BPL','dest1',6],['BPL','dest2',5],['BPL','dest3',5],
 ['HYD','BLR',p.hb],['BLR','dest4',3],['BLR','dest5',4],['BLR','dest6',4],['HYD','MUM',p.hm],['MUM','dest7',p.md],['MUM','dest8',p.md+1],['NAG','MUM',p.nm],['BPL','dest4',22,'cheap but slow transit link']];
 const links=L.map(([a,b,d,note])=>Object.assign({a:id[a],b:id[b],delay:d,bw:1},note?{note}:{}));
 const vnfs=[{name:'FW',level:1,proc:2,dem:5,setup:10},{name:'IDS',level:2,proc:12,dem:10,setup:15},{name:'MON',level:2,proc:4,dem:5,setup:6},{name:'WM',level:2,proc:3,dem:5,setup:6},{name:'TC',level:3,proc:4,dem:10,setup:12},{name:'ENC',level:3,proc:p.enc,dem:5,setup:8}];
 const pre=[[0,id.HYD],[1,id.NAG],[2,id.HYD],[4,id.BPL]];
 return {nodes,links,src:0,dsts:[6,7,8,9,10,11,12,13],vnfs,pre,trep:1,tint:1,tcp:1,tmax:p.T,omega:.5,theta:.5};
}
module.exports=mk;
if(require.main===module){
const out=[];
for(const hn of [3,4])for(const nb of [3,4])for(const hb of [4,5])for(const hm of [4,5,6])for(const md of [2,3])for(const nm of [5,8])for(const capH of [10,15])for(const capM of [0,20])for(const enc of [3,5])for(const T of [40,42,44,46]){
 const p={hn,nb,hb,hm,md,nm,capH,capM,enc,T};const c=mk(p);let r;try{r=E.runSPR(c);}catch(e){continue;}
 if(r.status!=='feasible')continue;const k=r.trace.map(s=>s.kind).join('');if(!k.includes('M1'))continue;
 // new-beats-old: VNF with both reused and new instance
 const I=Object.values(r.res.inst);const mix=[...new Set(I.map(i=>i.f))].filter(f=>I.some(i=>i.f===f&&i.isNew)&&I.some(i=>i.f===f&&!i.isNew));
 if(!mix.length)continue;
 if(E.runSPR(c,{m1:false}).status==='feasible')continue;if(E.runSPR(c,{m2:false,m3:false}).status==='feasible')continue;
 const t=E.runTSA(c);if(t.res.feasible)continue;
 const mf=E.minFeasible(c,E.runSPR,1,90),mS=E.minFeasible(c,x=>E.runSPR(x,{m1:false}),1,90),mP=E.minFeasible(c,x=>E.runSPR(x,{m2:false,m3:false}),1,90);
 out.push({p,k,J:r.res.J.toFixed(3),nNew:r.res.nNew,mix:mix.map(f=>c.vnfs[f].name),mf,mS,mP,tsa:t.res.worst,slack:T-r.res.worst,margin:Math.min(mS,mP)-T, lateA:r.trace[0].res.lateSum});
}
out.sort((a,b)=>(b.margin-a.margin)||(b.k.length-a.k.length));
console.log(out.length);out.slice(0,12).forEach(o=>console.log(JSON.stringify(o)));
}
