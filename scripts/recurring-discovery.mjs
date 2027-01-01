// v10.9: publisher-declared weekly dates. No indefinite RRULE guesses, no paid API.
import {createHash} from 'node:crypto';
import {qualityReason} from './event-quality.mjs';
import {reportSource} from './source-health.mjs';
const sources=[
 ['stones-throw','https://www.bellingham.org/eventdetail/31327/trivia-at-stones-throw-brewery'],
 ['schweinhaus-trivia','https://www.bellingham.org/eventdetail/32235/trivia-night'],
 ['beach-cat','https://www.bellingham.org/eventdetail/31533/trivia-night-at-beach-cat'],
 ['kulshan-sunnyland','https://www.bellingham.org/eventdetail/33382/trivia-night-at-sunnyland'],
 ['kulshan-k2','https://www.bellingham.org/eventdetail/32345/trivia-at-k2'],
 ['schweinhaus-karaoke','https://www.bellingham.org/eventdetail/32234/karaoke-night'],
 ['open-haus-jam','https://www.bellingham.org/eventdetail/32236/open-haus-jam']
].map(([id,url])=>({id,url,name:'Visit Bellingham · '+id}));
const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
const strip=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/gi,'&').replace(/&nbsp;/gi,' ').replace(/&#(?:39|x27);|&apos;/gi,"'").replace(/\s+/g,' ').trim();
const field=(s,id)=>strip(s.match(new RegExp('<span\\b[^>]*id=["\x27]'+id+'["\x27][^>]*>([\\s\\S]*?)</span>','i'))?.[1]);
const byLabel=(s,label)=>strip(s.match(new RegExp('<strong\\b[^>]*>\\s*'+label+'\\s*</strong>\\s*:\\s*(?:<span[^>]*>)?([\\s\\S]*?)(?:<br\\s*\\/?\\s*>|</div>)','i'))?.[1]);
function humanDate(v){
 const m=v.match(/^([A-Za-z]+) (\d{1,2}), (20\d{2})$/),mo=m&&months.indexOf(m[1])+1;
 if(!m||!mo)return '';
 const date=m[3]+'-'+String(mo).padStart(2,'0')+'-'+m[2].padStart(2,'0');
 const parsed=new Date(date+'T00:00Z');return Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===date?date:'';
}
function startTime(v){
 // Single start or an unambiguous same-meridiem range (e.g. 7 - 9 p.m.).
 const x=v.toLowerCase().replace(/\./g,'').replace(/\s+/g,' ').trim();
 const m=x.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*[-–—]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm))?$/);
 if(!m||+m[1]<1||+m[1]>12||+(m[2]||0)>59)return '';
 const ampm=m[3]||((m[4]&&+m[1]<=+m[4]&&+m[1]!==12)?m[6]:'');
 if(!ampm)return '';
 return String(+m[1]%12+(ampm==='pm'?12:0)).padStart(2,'0')+':'+(m[2]||'00');
}
export function parseWeeklyPublisher(source,html,today){
 const title=strip(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]),rec=strip(html.match(/<div\b[^>]*id=["']divRecDaily["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]);
 const rule=rec.match(/^Occurs\s*:\s*Every week on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday) until ([A-Za-z]+ \d{1,2}, 20\d{2})$/i);
 const start=humanDate(byLabel(html,'Starts')),until=rule&&humanDate(rule[2]),time=startTime(byLabel(html,'Time'));
 const venue=field(html,'location1'),city=field(html,'city1').replace(/,$/,'').trim(),addr=field(html,'address11').replace(/,$/,'').trim(),state=field(html,'state1');
 if(!title||!rule||!start||!until||!time||!venue||city!=='Bellingham'||state!=='WA'||until<today||start>until||/cancel|postpon|reschedul/i.test(title))return [];
 const dow=weekdays.findIndex(d=>d.toLowerCase()===rule[1].toLowerCase());
 let out=[];const d=new Date(today+'T12:00Z'), end=new Date(d);end.setUTCDate(end.getUTCDate()+28);
 const admission=byLabel(html,'Admission'),priceMatch=admission.match(/^\$(\d+(?:\.\d{1,2})?)$/);
 for(;d<end;d.setUTCDate(d.getUTCDate()+1)){
  const date=d.toISOString().slice(0,10);if(date<start||date>until||d.getUTCDay()!==dow)continue;
  const location=[venue,addr,city,state].filter(Boolean).join(', ');
  const row={external_id:'expanded-recurring-'+source.id+'-'+createHash('sha256').update([source.url,date,time].join('|')).digest('hex').slice(0,32),title,town:city,area:'Whatcom County',region:'US',event_date:date,time,category:'Music & Arts',who:'All Ages',frequency:'weekly',price:priceMatch?+priceMatch[1]:0,drive_min:25,match_score:90,source:'City of Bellingham Events',source_group:'Cities & Tourism',social_platform:'',url:source.url,image_url:'',description:'Price: Check publisher. '+location+'. Weekly schedule published through '+until+'; check organizer for exceptions.',_venue:location};
  if(!qualityReason(row))out.push(row);
 }
 return out;
}
export async function fetchRecurringDiscovery(){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const rows=[];for(const source of sources){
  try{const r=await fetch(source.url,{headers:{'User-Agent':'PNWEventsBot/2.0 (public calendar sync)'},signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('HTTP '+r.status);
   const text=(await r.text()).slice(0,3_000_000),found=parseWeeklyPublisher(source,text,today);reportSource('Recurring discovery',source,found);rows.push(...found);
  }catch(e){reportSource('Recurring discovery',source,[],[e])}
 }
 return rows;
}

export function markPublishedWeekly(rows) {
 const groups=new Map(),norm=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 for(const r of rows){
  if(!r.event_date||!/^\d{2}:\d{2}$/.test(r.time||'')||!r._venue||!r.title||!r.url||!r.source)continue;
  const key=[r.source,r.url,norm(r.title),norm(r.town),norm(r._venue),r.time].join('|');
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);
 }
 for(const group of groups.values()){
  const ds=[...new Set(group.map(r=>r.event_date))].sort(),s=new Set(ds),weekly=new Set();
  const shifted=(value,days)=>{const d=new Date(value+'T00:00Z');d.setUTCDate(d.getUTCDate()+days);return Number.isFinite(+d)?d.toISOString().slice(0,10):''};
  for(const d of ds)if(s.has(shifted(d,7))&&s.has(shifted(d,14))){weekly.add(d);weekly.add(shifted(d,7));weekly.add(shifted(d,14));}
  group.forEach(r=>{if(weekly.has(r.event_date)&&r.frequency==='one-time')r.frequency='weekly'});
 }
 return rows;
}
