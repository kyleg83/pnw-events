import {eventActivity,eventNonActivity,eventExpired,eventEnd,eventDescription,eventLinkKind,eventOfficialUrl,activityPhotoMatches,publisherPhotoMatches,eventLocalNow} from './event-policy.mjs';
import { readFile, mkdir, writeFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const ORIGIN='https://pnwevents.app';
const DEST=process.argv[2] || '_site';
const html=await readFile('index.html','utf8');
const api=html.match(/const SUPABASE_URL\s*=\s*'([^']+)'/)?.[1];
const key=html.match(/const SUPABASE_KEY\s*=\s*'([^']+)'/)?.[1];
const anon=key?.startsWith('sb_publishable_') || (()=>{try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'}catch{return false}})();
if(!api || !anon) throw new Error('Public catalog credentials not found; refusing to use elevated credentials.');
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain=x=>String(x??'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const norm=x=>plain(x).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const url=x=>{try{const u=new URL(x);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}};
const dateIn=(d,zone)=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).map(p=>[p.type,p.value]));return p.year+'-'+p.month+'-'+p.day};
const today=[dateIn(new Date(),'America/Los_Angeles'),dateIn(new Date(),'Etc/GMT+7')].sort()[0];
const fields='id,title,town,area,region,event_date,time,category,price,source,source_group,url,image_url,image_visual,venue_location,description,browse_key,school_notice,quality_reason';
const rows=[];
for(let off=0;off<=20000;off+=500){
  const q=new URL(api+'/rest/v1/pnw_event_catalog');
  q.search=new URLSearchParams({select:fields,event_date:'gte.'+today,order:'event_date.asc,id.asc',offset:String(off),limit:'500'});
  const res=await fetch(q,{headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(25000)});
  if(!res.ok)throw new Error('Public catalog read failed: '+res.status);
  const data=await res.json();if(!Array.isArray(data))throw new Error('Invalid catalog response');
  rows.push(...data);if(data.length<500)break;
  if(off===20000)throw new Error('Catalog exceeds safety limit; not publishing a partial sitemap');
}
if(!rows.length)throw new Error('Public catalog is empty; retaining last published deployment');

const buildNow=new Date(),localTimes={US:eventLocalNow('US',buildNow),BC:eventLocalNow('BC',buildNow)};
const bcRegion=r=>['BC','CA'].includes(r.region)||/british columbia/i.test(r.area||'')?'BC':'US';
const isEligible=r=>r.id!=null && /^\d{4}-\d{2}-\d{2}$/.test(r.event_date) &&
  !!plain(r.title) && !!plain(r.town) && !eventNonActivity(r) && !eventExpired(r,buildNow,localTimes[bcRegion(r)]) &&
  r.school_notice!==true && !/cancel|closure|notice|placeholder|private|duplicate/i.test(r.quality_reason||'') &&
  !/\b(?:cancelled|canceled|cancellation|postponed|closed|closing early|private event|not open to the public)\b/i.test(r.title) &&
  !/^(?:local event|untitled|event|tbd|calendar|upcoming events)$/i.test(r.title.trim()) &&
  !/^(?:day \d+|administrative day|professional development day|pro d day|early dismissal|school (?:reopens?|closed)|classes resume|winter break|spring break|parent.teacher conferences|no school)\b/i.test(r.title);
const groupKey=r=>r.browse_key&&!r.browse_key.startsWith('row:')?'group:'+r.browse_key+':'+r.event_date:'row:'+r.id;
const grouped=new Map();
for(const r of rows.filter(isEligible)){
  const k=groupKey(r); if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r);
}
if(!grouped.size)throw new Error('No eligible public events; retaining last deployment');
let photos={};
try{
 const q=new URL(api+'/rest/v1/app_photo_catalog');q.search=new URLSearchParams({select:'topic,photos'});
 const res=await fetch(q,{headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});
 if(res.ok)for(const row of await res.json())if(Array.isArray(row.photos))photos[row.topic]=row.photos.filter(p=>url(p.url)&&url(p.page)&&/^(?:CC BY(?:-SA)? [1-4]\.\d|CC0|Public domain)/i.test(p.license||'')&&/^[0-9a-f]{16}$/i.test(p.hash||'')&&/^[0-9a-f]{384}$/i.test(p.rgb||'')&&!/^Representative /i.test(p.title||'')&&activityPhotoMatches(row.topic,(p.title||'')+' '+(p.description||'')));
}catch{console.warn('Photo catalog unavailable; publishing without unverified fallback images.');}
const directLinks=new Map();
for(const [k,group] of grouped)directLinks.set(k,group.map(eventOfficialUrl).find(Boolean)||'');
// Recover individual links from publisher calendars that expose structured Event entries.
 // Exact title + calendar date, same publisher origin, unique match; never synthesize a URL.
 const unresolved=new Map();
 for(const [k,group] of grouped){
  if(directLinks.get(k))continue;
  const r=group[0],u=url(r.url);if(eventLinkKind(u)!=='publisher')continue;
  try{const x=new URL(u);if(x.protocol!=='https:'||!x.hostname.includes('.')||/^\d|^\[|\.local$|\.internal$|\.localhost$/i.test(x.hostname))continue;
   if(!unresolved.has(u))unresolved.set(u,[]);unresolved.get(u).push([k,r]);
  }catch{}
 }
 function* listingEvents(value){
  if(Array.isArray(value)){for(const item of value)yield* listingEvents(item);}
  else if(value&&typeof value==='object'){
   if([value['@type']].flat().some(t=>typeof t==='string'&&/(?:^|[\/#])\w*Event$/i.test(t)))yield value;
   for(const key of ['@graph','mainEntity','itemListElement','item','subEvent'])if(value[key])yield* listingEvents(value[key]);
  }
 }
 let recovered=0;
 const priority=[...unresolved.entries()].sort((a,b)=>b[1].length-a[1].length).slice(0,24);
 for(let off=0;off<priority.length;off+=4)await Promise.allSettled(priority.slice(off,off+4).map(async ([page,entries])=>{
  const response=await fetch(page,{redirect:'error',signal:AbortSignal.timeout(7000),headers:{'User-Agent':'PNWEventsLinkCheck/1.0','Accept':'text/html'}});
  if(!response.ok||!response.headers.get('content-type')?.includes('html')||Number(response.headers.get('content-length')||0)>1500000)return;
  const reader=response.body.getReader();let size=0,markup='',decoder=new TextDecoder();
  try{while(true){const {done,value}=await reader.read();if(done){markup+=decoder.decode();break}size+=value.length;if(size>1500000){await reader.cancel();return}markup+=decoder.decode(value,{stream:true});}}finally{reader.releaseLock();}
  const items=[];
  for(const m of markup.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
   try{for(const ev of listingEvents(JSON.parse(m[1]))){
    if(typeof ev.startDate!=='string'||typeof ev.url!=='string'||!ev.name)continue;
    const target=new URL(ev.url,page);if(target.origin!==new URL(page).origin||target.href===page||eventLinkKind(target.href)!=='direct')continue;
    items.push({title:norm(ev.name),date:ev.startDate.slice(0,10),url:target.href});
   }}catch{}
  }
  for(const [k,r] of entries){const candidates=[...new Set(items.filter(i=>i.title===norm(r.title)&&i.date===r.event_date).map(i=>i.url))];if(candidates.length===1){directLinks.set(k,candidates[0]);recovered++;}}
 }));
 console.log('Individual publisher links recovered from structured listings: '+recovered);
 // Bounded, rotating free link checks; other links remain source-supplied, not claimed verified.
const checkable=[...new Set([...directLinks.values()].filter(Boolean))];
const badLinks=new Set(),redirected=new Map();
const safeHost=u=>u.protocol==='https:'&&u.hostname.includes('.')&&!/^\d|^\[|\.local$|\.internal$|\.localhost$/i.test(u.hostname);
const validCheck=checkable.filter(v=>{try{return safeHost(new URL(v))}catch{return false}});
const first=validCheck.length?(Math.floor(Date.now()/21600000)*60)%validCheck.length:0;
const sample=[...validCheck.slice(first),...validCheck.slice(0,first)].slice(0,60);
for(let i=0;i<sample.length;i+=10)await Promise.allSettled(sample.slice(i,i+10).map(async original=>{
 let current=original;
 for(let j=0;j<4;j++){
  const u=new URL(current);if(!safeHost(u))return;
  let r=await fetch(u,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(5000),headers:{'User-Agent':'PNWEventsLinkCheck/1.0'}});
  if(r.status===405||r.status===501){r=await fetch(u,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(5000),headers:{'User-Agent':'PNWEventsLinkCheck/1.0','Range':'bytes=0-1023'}});await r.body?.cancel().catch(()=>{});}
  if([404,410].includes(r.status)){badLinks.add(original);return}
  if(r.status>=300&&r.status<400){const loc=r.headers.get('location');if(!loc)return;current=new URL(loc,u).href;if(eventLinkKind(current)!=='direct'){badLinks.add(original);return;}continue;}
  if(r.ok&&current!==original)redirected.set(original,current);return;
 }
}));
console.log('Publisher checks: '+sample.length+' attempted; '+badLinks.size+' confirmed unavailable or generic redirects.');
const manifest=Object.create(null), sitemap=[ORIGIN+'/'];
const indexEntries=[];
const health=new Map();
const clock=t=>{
 const s=plain(t),m=s.match(/^(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?:\s|$|[-–—])/i);
 if(m&&+m[1]>=1&&+m[1]<=12)return [Number(m[1])%12+(m[3][0].toLowerCase()==='p'?12:0),+(m[2]||0)];
 if(/\b[ap]\.?m\.?\b/i.test(s))return null;
 const h=s.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?:\s|$|[-–—])/);return h?[+h[1],+h[2]]:null;
};
const bc=r=>['BC','CA'].includes(r.region)||/british columbia/i.test(r.area||'');
const startDate=r=>{
 const c=clock(r.time);if(!c)return r.event_date;
 const [h,m]=c, hh=String(h).padStart(2,'0'),mm=String(m).padStart(2,'0');
 if(bc(r)&&r.event_date>='2026-03-08')return r.event_date+'T'+hh+':'+mm+':00-07:00';
 const zone=bc(r)?'America/Vancouver':'America/Los_Angeles';
 for(const off of ['-07:00','-08:00']){
  const iso=r.event_date+'T'+hh+':'+mm+':00'+off;
  const d=new Date(iso);
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(p=>[p.type,p.value]));
  if(dateIn(d,zone)===r.event_date&&parts.hour===hh&&parts.minute===mm)return iso;
 }
 return r.event_date;
};
const displayTime=r=>{const raw=plain(r.time);if(/\b[ap]\.?m\.?\b/i.test(raw))return raw;return (raw||'Check publisher for time').replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b(?!\s*[ap]\.?m)/gi,(_,h,m)=>(+h%12||12)+(m==='00'?'':':'+m)+' '+(+h>=12?'p.m.':'a.m.'))};
const displayDate=d=>new Intl.DateTimeFormat('en-US',{dateStyle:'full',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const style='*{box-sizing:border-box}body{margin:0;background:#f1f5f9;color:#142638;font:16px/1.55 system-ui,-apple-system,sans-serif}header{background:#0b2239;color:white;padding:18px 24px}header a{color:white;font-weight:750;text-decoration:none}main{max-width:780px;margin:28px auto;padding:0 16px}article{background:white;border:1px solid #dae2ea;border-radius:18px;overflow:hidden;box-shadow:0 4px 20px #12263b12}.body{padding:26px}[hidden]{display:none!important}img{display:block;width:100%;max-height:350px;object-fit:cover}h1{font-size:clamp(1.65rem,5vw,2.4rem);line-height:1.2;margin:8px 0 16px}.tag{font-weight:700;color:#30628c;font-size:14px}dt{font-weight:700;color:#425a70}dd{margin:0 0 12px}a.button{display:inline-block;background:#164e7d;color:white;text-decoration:none;padding:12px 17px;border-radius:9px;font-weight:700}a.secondary,button{background:white;color:#164e7d;border:1px solid #b9c9d8;border-radius:9px;padding:11px 15px;font:inherit;font-weight:650;cursor:pointer;text-decoration:none}.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}footer{padding:18px;text-align:center;color:#546777;font-size:14px}footer a{color:inherit}';
const layout=(title,meta,body)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(title)+'</title>'+meta+'<link rel="icon" href="/social-preview.jpg"><style>'+style+'</style></head><body><header><a href="/">PNW Events &amp; Activities</a></header><main>'+body+'</main><footer><a href="/">Browse all events</a> · <a href="/#privacy">Privacy</a> · <a href="/#terms">Terms</a> · <a href="mailto:support@pnwevents.app">Contact</a></footer></body></html>';
for(const [k,group] of grouped){
  const r=group[0], slug=createHash('sha256').update(k).digest('hex').slice(0,24);
  const path='/events/'+slug+'/', canonical=ORIGIN+path;
  const title=plain(r.title), town=plain(r.town), venue=plain(r.venue_location);
  const region=bc(r)?'British Columbia, Canada':'Washington, USA';
  const raw=plain(eventDescription(r)).replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[contact via publisher]');
  const excerpt=raw.length>220?raw.slice(0,217).replace(/\s+\S*$/,'')+'…':raw;
  const headline=title+' | '+town+' | PNW Events & Activities';
  const start=startDate(r), topic=eventActivity(r), candidate=directLinks.get(k), broken=badLinks.has(candidate),official=broken?'':redirected.get(candidate)||candidate||'';
  const sourcePhoto=group.find(x=>x.image_visual?.url===x.image_url&&!x.image_visual?.unavailable&&publisherPhotoMatches(x,topic));
  const pool=photos[topic]||[],stock=!sourcePhoto&&pool.length?pool[parseInt(slug.slice(0,8),16)%pool.length]:null;
  const photo=sourcePhoto?url(sourcePhoto.image_url):stock?url(stock.url):'';
  const source=plain(r.source)||'Unknown publisher',h=health.get(source)||{source,events:0,noImage:0,calendarOnly:0,missingDirect:0,checkedBroken:0};h.events++;if(!photo)h.noImage++;if(!official)h.missingDirect++;if(broken)h.checkedBroken++;if(eventLinkKind(r.url)==='calendar')h.calendarOnly++;health.set(source,h);
  const original=url(r.url), linkKind=eventLinkKind(original);
  const notice=official?'':linkKind==='calendar'?'Calendar listing only — the publisher did not supply an individual event page. The optional calendar feed downloads a calendar file.':broken?'The publisher link was unavailable during the last check.':'The publisher has not supplied an individual event page.';
  const end=eventEnd(r);
  const description=title+' in '+town+', '+region+' on '+displayDate(r.event_date)+'. '+(venue?'Venue: '+venue+'. ':'')+(official?'See the official listing for details.':'See the available event information.');
  const image=photo||ORIGIN+'/social-preview.jpg';
  let meta='<meta name="description" content="'+e(description)+'"><link rel="canonical" href="'+e(canonical)+'"><meta property="og:type" content="website"><meta property="og:url" content="'+e(canonical)+'"><meta property="og:title" content="'+e(headline)+'"><meta property="og:description" content="'+e(description)+'"><meta property="og:image" content="'+e(image)+'"><meta name="twitter:card" content="'+(photo?'summary_large_image':'summary')+'"><meta name="twitter:title" content="'+e(headline)+'"><meta name="twitter:description" content="'+e(description)+'"><meta name="twitter:image" content="'+e(image)+'">';
  // Only mark up physically located events where the publisher supplied an address.
  if(venue&&/\b\d{1,6}\s+\S/.test(venue)&&!/\b(virtual|online|zoom|tbd|to be announced)\b/i.test(venue)){
    const schema={'@context':'https://schema.org','@type':'Event',name:title,startDate:start,url:canonical,location:{'@type':'Place',name:venue,address:{'@type':'PostalAddress',streetAddress:venue,addressLocality:town,addressRegion:bc(r)?'BC':'WA',addressCountry:bc(r)?'CA':'US'}},description:description};
    if(photo)schema.image=[photo];
    if(end&&end.slice(0,10)===r.event_date&&clock(r.time))schema.endDate=startDate({...r,event_date:end.slice(0,10),time:end.slice(11)});
    if(official&&Number(r.price)>0)schema.offers={'@type':'Offer',price:Number(r.price),priceCurrency:bc(r)?'CAD':'USD',url:official};
    meta+='<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,'\\u003c')+'</script>';
  }
  const directions='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent([venue,town,region].filter(Boolean).join(', '));
  const price=Number(r.price)>0?(bc(r)?'CAD $':'US $')+Number(r.price).toFixed(2):/\b(?:price:\s*free|free admission|free to attend)\b/i.test(raw)?'Free':'Check official listing';
  const officialButton=official?'<a class="button" href="'+e(official)+'" target="_blank" rel="noopener noreferrer">Official event listing</a>':linkKind==='calendar'?'<a class="secondary" href="'+e(original)+'" target="_blank" rel="noopener noreferrer">Calendar feed (downloads file)</a>':linkKind==='publisher'?'<a class="secondary" href="'+e(original)+'" target="_blank" rel="noopener noreferrer">Publisher calendar</a>':'';
  const photoCredit=stock?'<p style="font-size:13px;color:#546777">Representative '+e(topic)+' photo · <a href="'+e(stock.page)+'">'+e(stock.artist||'Photographer')+'</a> · <a href="'+e(url(stock.licenseUrl)||stock.page)+'">'+e(stock.license)+'</a> · displayed cropped</p>':'';
  const body='<article>'+(photo?'<img src="'+e(photo)+'" alt="'+e(title)+'" referrerpolicy="no-referrer" onerror="this.hidden=true">':'')+'<div class="body">'+photoCredit+'<div class="tag">'+e(plain(r.category)||'Local event')+' · '+e(town)+'</div><h1>'+e(title)+'</h1><dl><dt>When</dt><dd>'+e(displayDate(r.event_date))+' · '+e(displayTime(r)+(end&&end.slice(0,10)===r.event_date&&/\[PNW_END:/.test(r.description||'')?' – '+displayTime({time:end.slice(11)}):''))+' ('+e(bc(r)?'BC':'WA')+' local time)</dd><dt>Where</dt><dd>'+e([venue,town,region].filter(Boolean).join(', '))+'</dd><dt>Price</dt><dd>'+e(price)+'</dd><dt>Source</dt><dd>'+e(plain(r.source)||'Public calendar')+'</dd></dl>'+(excerpt?'<p>'+e(excerpt)+'</p>':'')+(notice?'<p>'+e(notice)+'</p>':'')+'<p>Dates, availability and pricing can change. Confirm with the organizer before leaving.</p><div class="actions">'+officialButton+'<a class="secondary" href="'+e(directions)+'" target="_blank" rel="noopener noreferrer">Directions</a><button type="button" id="share">Share event</button></div><p id="share-status" role="status"></p><div class="actions"><a class="secondary" href="/">Explore more events &amp; sign in</a></div></div></article><script>document.getElementById("share").addEventListener("click",async()=>{const s=document.getElementById("share-status");try{if(navigator.share){await navigator.share({title:document.title,url:location.href});return;}await navigator.clipboard.writeText(location.href);s.textContent="Event link copied."}catch(e){if(e.name!=="AbortError")s.textContent="Copy the link from your browser address bar."}})</script>';
  const folder=join(DEST,'events',slug);await mkdir(folder,{recursive:true});await writeFile(join(folder,'index.html'),layout(headline,meta,body));
  for(const alias of group)manifest['cloud-'+alias.id]={path,official,broken};
  sitemap.push(canonical);
  indexEntries.push('<li><a href="'+e(path)+'">'+e(title)+'</a> — '+e(town)+' · '+e(displayDate(r.event_date))+'</li>');
}
await mkdir(join(DEST,'events'),{recursive:true});
await writeFile(join(DEST,'events','index.html'),layout('Upcoming local events | PNW Events & Activities','<link rel="canonical" href="'+ORIGIN+'/events/"><meta name="description" content="Browse upcoming public events in northwest Washington and British Columbia.">','<article class="body"><h1>Upcoming local events</h1><p>Browse individual public listings, or <a href="/">open the app</a> to personalize your plans.</p><ul>'+indexEntries.join('')+'</ul></article>'));
sitemap.push(ORIGIN+'/events/');
await writeFile(join(DEST,'event-pages.json'),JSON.stringify(manifest));
await writeFile(join(DEST,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+sitemap.map(x=>'<url><loc>'+e(x)+'</loc></url>').join('\n')+'\n</urlset>\n');
console.log('Published '+grouped.size+' unique event pages, '+Object.keys(manifest).length+' catalog ID mappings.');

const sourceRows=[...health.values()].sort((a,b)=>b.checkedBroken-a.checkedBroken||b.missingDirect-a.missingDirect||b.noImage-a.noImage||a.source.localeCompare(b.source));
const totals=sourceRows.reduce((a,r)=>{for(const k of ['events','noImage','calendarOnly','missingDirect','checkedBroken'])a[k]=(a[k]||0)+r[k];return a;},{});
const diagnosis={generatedAt:new Date().toISOString(),linksAttempted:sample.length,confirmedBrokenLinks:badLinks.size,totals,sources:sourceRows};
if(process.env.GITHUB_ACTIONS==='true')try{await writeFile('pnw-catalog-health.json',JSON.stringify(diagnosis,null,2))}catch{console.warn('Optional catalog health report could not be saved.')}
if(process.env.GITHUB_STEP_SUMMARY)try{
 const safe=v=>String(v).replace(/[|\r\n]/g,' ').replace(/[<>]/g,'');
 const report=['## Public event catalog health','', 'Unique upcoming events: '+totals.events+' · No relevant photo: '+totals.noImage+' · No direct link: '+totals.missingDirect+' · Calendar-only source: '+totals.calendarOnly,'','Link check sample: '+sample.length+' · Confirmed unavailable: '+badLinks.size+'. Unchecked or temporarily unavailable links are not claimed verified.','', '| Publisher | Events | Missing photo | Missing direct link | Calendar feed | Confirmed broken |','|---|---:|---:|---:|---:|---:|',...sourceRows.map(r=>'| '+[r.source,r.events,r.noImage,r.missingDirect,r.calendarOnly,r.checkedBroken].map(safe).join(' | ')+' |'),'','No user information is included. Publisher health and failed feed checks are in the Sync PNW Events workflow.',''].join('\n');
 await appendFile(process.env.GITHUB_STEP_SUMMARY,report+'\n');
}catch{console.warn('Optional catalog health summary could not be written.');}
