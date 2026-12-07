const E=require('../js/engine.js');
// two regions, 4 destinations each, longer paths, WM and ENC installed nowhere
function mk(p){
 const N=[['Studio',0,90,400],['HYD',p.capH,250,400],['NAG',0,330,300],['BPL',p.capB,330,190],['JBP',0,470,190],['BLR',20,330,520],['CHN',p.capC,470,560],
 ['dest1',0,200,60],['dest2',0,330,40],['dest3',0,470,60],['dest4',0,620,150],['dest5',0,180,640],['dest6',0,330,660],['dest7',0,560,670],['dest8',0,640,520]];
 const nodes=N.map(([s,cap,x,y])=>({name:s,short:s,cap,x,y}));const id=Object.fromEntries(N.map((n,i)=>[n[0],i]));
 const L=[['Studio','HYD',1],['HYD','NAG',p.hn],['NAG','BPL',p.nb],['BPL','JBP',p.bj],['BPL','dest1',5],['BPL','dest2',4],['JBP','dest3',3],['JBP','dest4',4],
 ['HYD','BLR',p.hb],['BLR','CHN',p.bc],['BLR','dest5',4],['BLR','dest6',4],['CHN','dest7',3],['CHN','dest8',3],['NAG','JBP',p.nj],['BPL','CHN',p.slow,'cheap but slow transit link']];
 const links=L.map(([a,b,d,note])=>Object.assign({a:id[a],b:id[b],delay:d,bw:1},note?{note}:{}));
 const vnfs=[{name:'FW',full:'Firewall',level:1,proc:2,dem:5,setup:10},{name:'IDS',full:'Intrusion detection',level:2,proc:12,dem:10,setup:15},{name:'MON',full:'Traffic monitor',level:2,proc:4,dem:5,setup:6},{name:'WM',full:'Watermarking',level:2,proc:3,dem:5,setup:6},{name:'TC',full:'Transcoder',level:3,proc:4,dem:10,setup:12},{name:'ENC',full:'Encryption',level:3,proc:p.enc,dem:5,setup:8}];
 const pre=[[0,id.HYD],[1,id.NAG],[2,id.HYD],[4,id.BPL]];
 return {nodes,links,src:0,dsts:[7,8,9,10,11,12,13,14],vnfs,pre,trep:1,tint:1,tcp:1,tmax:p.T,omega:.5,theta:.5};
}
module.exports=mk;
if(require.main===module){
const out=[];
for(const hn of [3,4])for(const nb of [3,4])for(const bj of [3,4])for(const hb of [4,5])for(const bc of [3,4])for(const nj of [6,9])for(const capH of [5])for(const capB of [5,10,15])for(const capC of [0])for(const enc of [2,3])for(const slow of [20])for(const T of [40,42,44,46,48]){
 const p={hn,nb,bj,hb,bc,nj,capH,capB,capC,enc,slow,T};const c=mk(p);let r;try{r=E.runSPR(c);}catch(e){continue;}
 if(r.status!=='feasible')continue;const k=r.trace.map(s=>s.kind).join('');if(!k.includes('M1')||!/M2|M3/.test(k))continue;
 const I=Object.values(r.res.inst);const mix=[...new Set(I.map(i=>i.f))].filter(f=>I.some(i=>i.f===f&&i.isNew)&&I.some(i=>i.f===f&&!i.isNew));
 if(!mix.length)continue;
 const H=r.H;const top=H.groups[H.root].children.map(g=>H.groups[g].members.length).sort().join(',');if(top!=='4,4')continue;
 if(E.runSPR(c,{m1:false}).status==='feasible')continue;if(E.runSPR(c,{m2:false,m3:false}).status==='feasible')continue;
 const t=E.runTSA(c);if(t.res.feasible)continue;
 const mf=E.minFeasible(c,E.runSPR,1,90),mS=E.minFeasible(c,x=>E.runSPR(x,{m1:false}),1,90),mP=E.minFeasible(c,x=>E.runSPR(x,{m2:false,m3:false}),1,90);
 out.push({p,k,J:r.res.J.toFixed(3),nNew:r.res.nNew,mix:mix.map(f=>c.vnfs[f].name),mf,mS,mP,tsa:t.res.worst,margin:Math.min(mS,mP)-T,mono:mf<=T});
}
out.sort((a,b)=>(a.k.length-b.k.length)||(b.margin-a.margin));
console.log(out.length);out.slice(0,12).forEach(o=>console.log(JSON.stringify(o)));
}
