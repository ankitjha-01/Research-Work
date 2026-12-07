const mk=require('./design.js');
const links=[['Studio','HYD',1,1],['HYD','NAG',3,1],['NAG','BPL',4,1],['BPL','Delhi',6,1],['BPL','Jaipur',5,1],['BPL','Lucknow',5,1],
['HYD','BLR',5,1],['BLR','Chennai',3,1],['BLR','Kochi',4,1],['BLR','Madurai',4,1],['BPL','Chennai',22,1]];
module.exports=(T)=>mk({links,tmax:T});
if(require.main===module){for(const T of process.argv.slice(2))mk.report(module.exports(+T));}
