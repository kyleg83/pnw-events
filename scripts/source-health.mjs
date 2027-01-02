// Public publisher health only. No credentials, new database tables, paid APIs or event deletions.
import {appendFile,writeFile} from 'node:fs/promises';
const records=new Map();
const safeError=e=>{const m=String(e?.message||e||'');return m.match(/HTTP \d{3}/)?.[0]||(/timeout|abort/i.test(m)?'Timeout':'Publisher request or parse failed')};
export function reportSource(kind,source,rows,errors=[],stats={}){
 const candidates=Array.isArray(rows)?new Set(rows.map(r=>r.external_id)).size:Number(rows)||0;
 const failures=[...new Set(errors.filter(Boolean).map(safeError))];
 const status=candidates?(failures.length?'partial':'retrieving'):failures.some(e=>/HTTP (403|429)/.test(e))?'access-denied':failures.length?'unavailable':'no-eligible-events';
 const record={kind,id:source.id,name:source.name,status,candidates,errors:failures,failedRequests:errors.filter(Boolean).length,...stats};
 records.set(kind+':'+source.id,record);console.log('Source health '+JSON.stringify(record));return record;
}
export function healthSnapshot(){return [...records.values()].sort((a,b)=>a.kind.localeCompare(b.kind)||a.name.localeCompare(b.name));}
export async function writeHealthSummary({candidates=0,upserts=0,suppressed=0,success=false}={}){
 const rows=healthSnapshot(),counts={};rows.forEach(r=>{counts[r.status]=(counts[r.status]||0)+1});
 const summary=['## PNW publisher health','',success?'**Synchronization succeeded.**':'**Synchronization did not complete; inspect the job logs.**','',
   '### Source health dashboard', '', 'Attention needed: '+rows.filter(r=>['unavailable','access-denied','partial'].includes(r.status)).length+' · Zero eligible events: '+rows.filter(r=>r.status==='no-eligible-events').length, '',
   'Public source checks: '+rows.length+' · '+Object.entries(counts).map(([k,v])=>k+': '+v).join(' · '),'',
   'Event candidates: '+candidates+' · Supabase upsert rows: '+upserts+' · Suppressed: '+suppressed,'',
   '| Source | Importer | Status | Candidates | Failed requests | Error |','| --- | --- | --- | ---: | ---: | --- |',
   ...rows.map(r=>'| '+[r.name,r.kind,r.status,r.candidates,r.failedRequests,r.errors.join('; ')].map(v=>String(v).replace(/[|\r\n]/g,' ')).join(' | ')+' |'),
   '', 'Zero results are not proof a publisher has no events. This report covers sources attempted in this run. Upserts include updates as well as inserts.',''].join('\n');
 const report={generatedAt:new Date().toISOString(),success,candidates,upserts,suppressed,counts,sources:rows};
 if(process.env.GITHUB_ACTIONS==='true')try{await writeFile('pnw-source-health.json',JSON.stringify(report,null,2))}catch{console.warn('Optional health report could not be saved.')}
 console.log('Source health totals '+JSON.stringify({checked:rows.length,counts,candidates,upserts,suppressed,success}));
 if(process.env.GITHUB_STEP_SUMMARY)try{await appendFile(process.env.GITHUB_STEP_SUMMARY,summary+'\n')}catch{console.warn('Unable to write optional GitHub job summary; source health remains in logs.')}
}
