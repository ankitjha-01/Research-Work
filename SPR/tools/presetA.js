const E=require('../js/engine.js');
const NET={nodes:[{name:'s',cap:0},{name:'A',cap:0},{name:'B',cap:0},{name:'C',cap:0},{name:'D',cap:0},{name:'Z',cap:20},{name:'d1',cap:0},{name:'d2',cap:0},{name:'d3',cap:0},{name:'d4',cap:0},{name:'d5',cap:0}],
links:[[0,1,3],[1,2,4],[1,3,5],[2,3,3],[3,4,3],[3,5,6],[4,6,4],[4,7,5],[4,8,6],[4,9,15],[4,10,16],[5,9,2],[5,10,3]].map(([a,b,d])=>({a,b,delay:d,bw:1}))};
const cfg=Object.assign({},NET,{src:0,dsts:[6,7,8,9,10],vnfs:[{name:'FW',level:1,proc:2,dem:5,setup:10},{name:'IDS',level:2,proc:12,dem:10,setup:15},{name:'MON',level:2,proc:4,dem:5,setup:6},{name:'LB',level:2,proc:3,dem:5,setup:6},{name:'NAT',level:3,proc:2,dem:5,setup:8}],
pre:[[0,1],[1,2],[2,3],[3,3],[4,4]],trep:1,tint:1,tcp:1,tmax:+(process.argv[2]||40),omega:.5,theta:.5});
module.exports=cfg;
if(require.main===module){
const r=E.runSPR(cfg);const M=r.M;
console.log('hier',r.H.groups.map(g=>g.label+':'+g.members.map(d=>M.nodes[d].name)+' c='+M.nodes[g.centre].name).join(' | '));
for(const s of r.trace){const a=M.dsts.map(d=>s.res.arr[d].t).join('/');console.log(s.kind,s.pair||'',s.move?s.move.text:s.text,'| J',s.res.J.toFixed(3),'BW',s.res.BW,'arr',a, s.move?('score '+s.move.score.toFixed(2)):'');}
console.log(r.status, r.ms.toFixed(1)+'ms', 'order ok',E.checkOrder(M,r.res));
const t=E.runTSA(cfg);console.log('TSA hosts',t.stage1.hosts.map(h=>M.nodes[h].name),'J',t.res.J.toFixed(3),'BW',t.res.BW,'arr',M.dsts.map(d=>t.res.arr[d].t).join('/'),'groups',JSON.stringify(t.groups.map(g=>({d:g.dests,div:g.div,own:g.own}))));
console.log('noM1',E.runSPR(cfg,{m1:false}).status,'noM2',E.runSPR(cfg,{m2:false}).status);
}
