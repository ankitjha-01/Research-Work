const E=require('../js/engine.js');const S=require('./load.js');
const r=E.runSPR(S);const M=r.M;const nm=v=>M.nodes[v].short;
console.log('BW0',M.BW0,'S0',M.S0,'wBw',M.wBw,'wSet',M.wSet);
console.log('merges',r.H.merges.map(m=>r.H.groups[m.a].label+'+'+r.H.groups[m.b].label+'='+r.H.groups[m.g].label+'@'+m.x));
for(const s of r.passA.steps){const w=s.why;console.log('L'+s.l,'cur',nm(w.cur),'tgt',nm(w.tgt),'order',w.order.map(x=>M.V[x.f].name+'@'+nm(x.at)).join('>'),'bw',w.routeBw,'d',w.routeDelay);
 for(const f in w.tables)console.log('   ',M.V[f].name,w.tables[f].rows.map(x=>nm(x.v)+'('+x.kind+' xb'+x.xb+' xd'+x.xd+' su'+x.setup+' c'+x.cost.toFixed(3)+')').join(' '));}
for(const s of r.trace.slice(1)){console.log(s.kind,s.pair||'',s.move.text,'gain',s.move.gain,'dJ',s.move.dJ&&s.move.dJ.toFixed(3),'score',s.move.score);
 if(s.options)console.log('  options:',s.options.map(o=>o.text+' g'+o.gain+' dJ'+(o.dJ||0).toFixed(3)).join('\n   '));if(s.pairInfo)console.log('  pair',s.pairInfo);}
console.log(JSON.stringify(r.res.events.map(e=>[e.k,e.f!==undefined?M.V[e.f].name:'',nm(e.v),e.t0,e.t1])));
const t=E.runTSA(S);console.log('TSA tried',t.stage1.tried.map(x=>nm(x.vt)+':'+x.cost.toFixed(3)).join(' '));
console.log('steiner',t.stage1.st.edges.map(e=>nm(e.u)+'-'+nm(e.v)).join(' '),'stage2',JSON.stringify(t.stage2Log.map(x=>({f:M.V[x.f].name,g:x.group.map(nm),conn:nm(x.conn),cur:x.curCost.toFixed(3),best:x.best>=0?nm(x.best):'-',bc:x.bestCost.toFixed(3)}))));
console.log('dist', M.dsts.map(a=>M.dsts.map(b=>M.d[a][b]).join(',')).join(' | '));
