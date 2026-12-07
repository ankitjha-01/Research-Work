// Engine checks: known example + random networks (no crash, valid trees, J recomputed)
const E=require('../js/engine.js');const S=require('./load.js');const A=require('./presetA.js');
let ok=0,bad=0;const chk=(c,m)=>{if(c)ok++;else{bad++;console.log('FAIL',m);}};
const r=E.runSPR(S);chk(r.status==='feasible','story feasible');chk(Math.abs(r.res.J-0.548)<1e-3,'story J');chk(r.res.worst===42,'story worst');chk(r.res.nNew===4,'story 4 new');
chk(r.trace.map(s=>s.kind).join()==='A,M1,M2,M3','story move sequence');
const ra=E.runSPR(A);chk(Math.abs(ra.res.J-0.364)<1e-3,'preset A J = known optimum 0.364');
function rnd(seed){let s=seed;return()=>((s=(s*16807)%2147483647)/2147483647);}
let feas=0,tsaLate=0,n=0;
for(let seed=1;seed<=300;seed++){
 const R=rnd(seed);const nN=8+Math.floor(R()*7);const nodes=[];for(let i=0;i<nN;i++)nodes.push({name:'n'+i,cap:R()<.35?Math.floor(R()*25):0,x:0,y:0});
 const links=[];for(let i=1;i<nN;i++)links.push({a:i,b:Math.floor(R()*i),delay:1+Math.floor(R()*8),bw:1+Math.floor(R()*2)});
 for(let k=0;k<nN/2;k++){const a=Math.floor(R()*nN),b=Math.floor(R()*nN);if(a!==b&&!links.some(l=>(l.a===a&&l.b===b)||(l.a===b&&l.b===a)))links.push({a,b,delay:1+Math.floor(R()*12),bw:1+Math.floor(R()*2)});}
 const dsts=[];while(dsts.length<2+Math.floor(R()*4)){const d=1+Math.floor(R()*(nN-1));if(!dsts.includes(d))dsts.push(d);}
 const vnfs=[{name:'A',level:1,proc:1+Math.floor(R()*4),dem:5,setup:8},{name:'B',level:2,proc:2+Math.floor(R()*10),dem:5,setup:12},{name:'C',level:2,proc:1+Math.floor(R()*5),dem:5,setup:6},{name:'D',level:2,proc:1+Math.floor(R()*4),dem:5,setup:6},{name:'E',level:3,proc:1+Math.floor(R()*4),dem:5,setup:9}];
 const pre=[];for(let f=0;f<5;f++){const v=Math.floor(R()*nN);pre.push([f,v]);}
 const cfg={nodes,links,src:0,dsts,vnfs,pre,trep:1,tint:1,tcp:1,tmax:20+Math.floor(R()*40),omega:.5,theta:.5};
 let x,t;try{x=E.runSPR(cfg);t=E.runTSA(cfg);}catch(e){chk(false,'crash seed '+seed+' '+e.stack);continue;}
 n++;
 // validity of whatever SPR returns
 chk(E.checkOrder(x.M,x.res),'order seed '+seed);chk(x.res.capOk,'capacity seed '+seed);
 const Jre=x.M.wBw*x.res.transfers.reduce((s,q)=>s+q.bw,0)+x.M.wSet*Object.values(x.res.inst).filter(i=>i.isNew).reduce((s,i)=>s+vnfs[i.f].setup,0);
 chk(Math.abs(Jre-x.res.J)<1e-9,'J recompute seed '+seed);
 chk(x.status==='feasible'?x.res.feasible:true,'feasible flag seed '+seed);
 if(t.res){chk(E.checkOrder(t.M,t.res),'tsa order seed '+seed);}
 if(x.status==='feasible')feas++; if(t.res&&!t.res.feasible&&x.status==='feasible')tsaLate++;
}
console.log(`checks ${ok} passed, ${bad} failed; random cases ${n}: SPR feasible ${feas}, of those TSA late ${tsaLate}`);
