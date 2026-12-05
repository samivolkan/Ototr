// Operator-side evidence report. Does not import local captures into trusted server audits.
import {readFile,writeFile} from 'node:fs/promises';import {join} from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {auditDocument,pilotPages,provider} from '../supabase/functions/seo-pipeline/core.mjs';
const {parseHTML}=await import(pathToFileURL(process.env.OTOTR_LINKEDOM_MODULE).href);
const directory=process.argv[2];if(!directory)throw Error('Provide private capture directory');
const reports=[];
for(const [id,url] of Object.entries(pilotPages)){
 const html=await readFile(join(directory,id+'.html'),'utf8'),metadata=JSON.parse((await readFile(join(directory,id+'.json'),'utf8')).replace(/^\uFEFF/,''));
 if(metadata.status!==200||metadata.url!==url)throw Error('INVALID_CAPTURE');
 reports.push({branch:id,url,provider,metadata,sha256:createHash('sha256').update(html).digest('hex'),checks:auditDocument(parseHTML(html).document,url,/\b(noindex|none)\b/i.test(metadata.xRobots||'')),execution:'local-captured-public-html',googleIndex:'not_checked',serverDatabaseWritten:false});
}
await writeFile(join(directory,'results.json'),JSON.stringify(reports,null,2));
console.log(JSON.stringify(reports.map(r=>({branch:r.branch,status:r.metadata.status,checks:r.checks.map(c=>({rule:c.rule,result:c.result,evidence:c.evidence}))})),null,2));
