const fs=require('fs');const vm=require('vm');
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../data/network.js','utf8')+';this.STORY=STORY;',ctx);
module.exports=ctx.STORY;
