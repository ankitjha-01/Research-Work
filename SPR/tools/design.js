const E=require('../js/engine.js');
function mk(o={}){
const N=[ // name, short, cap, x,y
['Studio Hyderabad','Studio',0,520,520],['Hyderabad DC','HYD',0,560,470],['Nagpur DC','NAG',0,560,350],['Bhopal DC','BPL',0,470,270],
['Bengaluru DC','BLR',20,520,660],['Delhi','Delhi',0,450,90],['Jaipur','Jaipur',0,330,150],['Lucknow','Lucknow',0,620,150],
['Chennai','Chennai',0,650,700],['Kochi','Kochi',0,430,780],['Madurai','Madurai',0,560,800]];
const nodes=N.map(([name,short,cap,x,y])=>({name,short,cap,x,y}));
const id=Object.fromEntries(N.map((n,i)=>[n[1],i]));
const L=o.links||[['Studio','HYD',1,1],['HYD','NAG',5,1],['NAG','BPL',4,1],['BPL','Delhi',6,1],['BPL','Jaipur',5,1],['BPL','Lucknow',5,1],
['HYD','BLR',6,1],['BLR','Chennai',3,1],['BLR','Kochi',4,1],['BLR','Madurai',4,1],['BPL','Chennai',22,1]];
const links=L.map(([a,b,d,bw])=>({a:id[a],b:id[b],delay:d,bw}));
const vnfs=[{name:'FW',level:1,proc:2,dem:5,setup:10},{name:'IDS',level:2,proc:12,dem:10,setup:15},{name:'MON',level:2,proc:4,dem:5,setup:6},{name:'WM',level:2,proc:3,dem:5,setup:6},{name:'TC',level:3,proc:4,dem:10,setup:12}];
const pre=(o.pre||[['FW','HYD'],['IDS','NAG'],['MON','HYD'],['WM','HYD'],['TC','BPL']]).map(([f,v])=>[vnfs.findIndex(x=>x.name===f),id[v]]);
return {nodes,links,src:0,dsts:['Delhi','Jaipur','Lucknow','Chennai','Kochi','Madurai'].map(x=>id[x]),vnfs,pre,trep:1,tint:1,tcp:1,tmax:o.tmax||40,omega:.5,theta:.5};
}
module.exports=mk;
function report(cfg){
const r=E.runSPR(cfg);const M=r.M;const nm=v=>M.nodes[v].short;
console.log('T',cfg.tmax,'BW0',M.BW0,'S0',M.S0);
console.log('hier',r.H.groups.filter(g=>!g.leaf).map(g=>g.label+':{'+g.members.map(nm)+'} c='+nm(g.centre)+' h='+g.height).join(' | '));
for(const s of r.trace){console.log(' ',s.kind,s.pair||'',s.move?s.move.text:s.text,'| J',s.res.J.toFixed(3),'BW',s.res.BW,'new',s.res.nNew,'arr',M.dsts.map(d=>s.res.arr[d].t).join('/'));}
console.log(' SPR',r.status,r.ms.toFixed(1)+'ms order',E.checkOrder(M,r.res),'cap',r.res.capOk);
const t=E.runTSA(cfg);console.log(' TSA hosts',t.stage1.hosts.map(nm).join(','),'J',t.res.J.toFixed(3),'BW',t.res.BW,'new',t.res.nNew,'arr',M.dsts.map(d=>t.res.arr[d].t).join('/'),'groups',t.groups.map(g=>g.dests.map(nm)+'@div'+g.div).join(';'));
const mf=(o)=>E.minFeasible(cfg,(c)=>E.runSPR(c,o),1,200);
console.log(' minT  SPR',mf({}),' noM1(serial)',mf({m1:false}),' noM2/M3(no push)',mf({m2:false,m3:false}),' noM2',mf({m2:false}),' TSA',E.minFeasible(cfg,E.runTSA,1,200));
}
if(require.main===module) report(mk({tmax:+(process.argv[2]||40)}));
module.exports.report=report;
