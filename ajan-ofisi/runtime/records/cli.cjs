'use strict';
const fs=require('node:fs');
const {RecordService,validate}=require('./service.cjs');
async function main(){
 const [command,...args]=process.argv.slice(2);
 if(command==='dogrula'){
  if(args.length!==2)throw Error('Kullanım: npm run records -- dogrula task dosya.json');
  const result=validate(args[0],JSON.parse(fs.readFileSync(args[1],'utf8')));console.log(JSON.stringify(result,null,2));if(!result.gecerli)process.exitCode=1;return;
 }
 if(['ozet','ozet-kaydet','tirmanma'].includes(command)){
  if(args.length>1)throw Error('En fazla bir veri klasörü belirtin.');
  const service=new RecordService({directory:args[0]});
  const result=command==='ozet'?service.dailySummary():command==='ozet-kaydet'?await service.saveDailySummary():await service.escalate();
  console.log(JSON.stringify(result,null,2));return;
 }
 throw Error('Komutlar: dogrula <şema> <dosya>, ozet [veri klasörü], ozet-kaydet [veri klasörü], tirmanma [veri klasörü].');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
