import {reportSource} from './source-health.mjs';
// Public publisher pages only; bounded fetches, no API credentials or subscriptions.
import {createHash} from 'node:crypto';
import {qualityReason} from './event-quality.mjs';
export const COMMUNITY_SOURCES=[
 {id:'richmond-tourism',name:'Tourism Richmond',url:'https://www.tourismrichmond.com/events/',kind:'schema',town:'Richmond',region:'BC'},
 {id:'surrey-city',name:'City of Surrey Events',url:'https://www.surrey.ca/news-events/events',kind:'surrey',path:'/news-events/events/',town:'Surrey',region:'BC'},
 {id:'anacortes-chamber',name:'Anacortes Chamber of Commerce',url:'https://business.anacortes.org/events/',kind:'anacortes',path:'/events/details/',town:'Anacortes',region:'US'},
 {id:'delta-city',name:'City of Delta',url:'https://www.delta.ca/community-culture/happening-delta/events-calendar',fallback:'https://www.delta.ca/community-culture/happening-delta/city-events',kind:'delta',path:'/community-culture/happening-delta/events-calendar/',town:'Delta',region:'BC'},
 {id:'mission-city',name:'City of Mission',url:'https://www.mission.ca/community-environment/community-events',kind:'mission',path:'/community-environment/community-events/',town:'Mission',region:'BC',listingPages:['https://www.mission.ca/clarke-theatre/events-clarke-theatre'],seeds:['https://www.mission.ca/community-environment/community-events/alien-panto','https://www.mission.ca/community-environment/community-events/mss-presents-vocal-showcase-night','https://www.mission.ca/community-environment/community-events/hysteria-def-leppard-w-special-guests-blackout','https://www.mission.ca/community-environment/community-events/vancouver-international-mountain-film-festival-0','https://www.mission.ca/community-environment/community-events/paddling-film-fest']},
 {id:'anacortes-rockfish',name:'Anacortes Rockfish Grill',url:'https://anacortesrockfish.com/events/',kind:'schema',venue:'Rockfish Grill, Anacortes, WA',town:'Anacortes',region:'US'},
 {id:'langley-tourism',name:'Tourism Langley',url:'https://www.tourism-langley.ca/events/',kind:'langley',path:'/event/',town:'Langley',region:'BC'},
];
const clean=v=>String(v??'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&(?:amp|#0*38);/gi,'&').replace(/&(?:nbsp|#160);/gi,' ').replace(/&(?:#39|apos|rsquo|#8217);/gi,"'").replace(/&quot;/gi,'"').replace(/\s+/g,' ').trim();
const attr=(s,n)=>s.match(new RegExp('(?:^|\\s)'+n+'=["\']([^"\']+)["\']','i'))?.[1]||'';
const absolute=(v,base)=>{try {if(!v)return '';let u=new URL(String(v),base);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}};
const iso=(v)=>{const d=String(v||'').slice(0,10);if(!/^20\d{2}-\d{2}-\d{2}$/.test(d))return '';const x=new Date(d+'T00:00:00Z');return Number.isFinite(+x)&&x.toISOString().slice(0,10)===d?d:''};
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const human=s=>{let m=String(s||'').match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2})\b/i);return m?iso(m[3]+'-'+String(months.indexOf(m[1].slice(0,3).toLowerCase())+1).padStart(2,'0')+'-'+m[2].padStart(2,'0')):''};
const clock=s=>{let m=String(s||'').match(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\b/i);return m&&+m[1]>=1&&+m[1]<=12&&+(m[2]||0)<60?String(+m[1]%12+(m[3].toLowerCase()==='p'?12:0)).padStart(2,'0')+':'+(m[2]||'00'):'Check link'};
function dateTime(v,region){const date=iso(v);if(!date)return {};let m=String(v).match(/T(\d{2}):(\d{2})/);if(!m)return {date,time:'Check link'};if(+m[1]>23||+m[2]>59)return {};if(/Z$|[+-]\d{2}:?\d{2}$/.test(v)){let x=new Date(v);if(!Number.isFinite(+x))return {};let zone=region==='BC'&&+x>=Date.parse('2026-03-08T10:00:00Z')?'Etc/GMT+7':'America/Los_Angeles';let p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(x).map(p=>[p.type,p.value]));return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute}}return {date,time:m[1]+':'+m[2]};}
const localToday=r=>new Intl.DateTimeFormat('en-CA',{timeZone:r==='BC'&&Date.now()>=Date.parse('2026-03-08T10:00:00Z')?'Etc/GMT+7':'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const h1=h=>clean(h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
const og=(h,base)=>{for(let m of h.matchAll(/<meta\b([^>]+)>/gi))if(attr(m[1],'property')==='og:image')return absolute(attr(m[1],'content'),base);return ''};
const byClass=(h,c,t='span')=>[...h.matchAll(new RegExp('<'+t+'\\b[^>]*class=["\'][^"\']*\\b'+c+'\\b[^"\']*["\'][^>]*>([\\s\\S]*?)<\\/'+t+'>','gi'))].map(m=>clean(m[1]));
function row(s,e,today=localToday(s.region)){
 let title=clean(e.title), date=iso(e.date), venue=clean(e.venue), link=absolute(e.url,s.url);
 if(!title||!date||date<today||!link||link===s.url||!venue)return null;
 let town=s.town;if(s.kind==='langley'&&/\baldergrove\b/i.test(venue))town='Aldergrove';
 if(s.kind==='anacortes'&&!/\banacortes\b/i.test(venue))return null;
 let result={external_id:'expanded-v107-'+s.id+'-'+createHash('sha256').update([link,date,e.time||'Check link'].join('|')).digest('hex').slice(0,32),title,town,area:s.region==='BC'?'BC (~90 min)':'Skagit County',region:s.region,event_date:date,time:e.time||'Check link',category:'Community',who:'All Ages',frequency:'one-time',price:0,drive_min:25,match_score:90,source:s.name,source_group:'Cities & Tourism',social_platform:'',url:link,image_url:e.image||'',description:('Price: Check publisher. '+venue+'. '+clean(e.description)).slice(0,220),_venue:venue};
 return qualityReason(result)?null:result;
}
export function parseDeltaCards(s,h,today=localToday(s.region)){
 const r=[];for(const m of h.matchAll(/<div\b[^>]*class=["']m-card["'][^>]*>([\s\S]*?)(?=<div\b[^>]*class=["']m-card["']|$)/gi)){
  const a=m[1].match(/<h2\b[^>]*class=["'][^"']*m-card__title[^"']*["'][^>]*>\s*<a\b([^>]+)>([\s\S]*?)<\/a>/i),p=m[1].match(/<p\b[^>]*class=["'][^"']*m-card__content[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  if(!a||!p)continue;const stamp=clean(p[1]).split('|').map(x=>x.trim());if(!stamp[1]||/[-–—]\s*\d/.test(stamp[0]))continue;
  let link=absolute(attr(a[1],'href'),s.fallback);if(!link)continue;
  // Official card may link to Delta's public content hostname. Preserve the publisher's link.
  let x=row(s,{title:clean(a[2]),date:human(stamp[0]),time:'Check link',venue:stamp[1],url:link,image:absolute(attr(m[1].match(/<img\b([^>]+)>/i)?.[1]||'','src'),s.fallback)},today); if(x)r.push(x);
 }return r;
}
export function linksFor(s,h){let out=new Set();for(let m of h.matchAll(/<a\b([^>]+)>/gi)){let v=absolute(attr(m[1],'href'),s.url);if(!v)continue;let u=new URL(v);if(u.hostname!==new URL(s.url).hostname||!u.pathname.startsWith(s.path)||u.pathname===s.path||/list-event|community-event-hosting-application|surrey-civic-plaza$|cloverdale-fairgrounds$/.test(u.pathname))continue;u.hash='';u.search='';out.add(u.href)}return [...out].slice(0,30);}
export function parseCommunity(s,h,base=s.url,today=localToday(s.region)){
 const result=[],add=e=>{let r=row(s,e,today);if(r)result.push(r)};
 if(s.kind==='schema'){
  for(let m of h.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){let x;try{x=JSON.parse(m[1])}catch{continue}if(x['@type']!=='Event'||/cancel|postpon/i.test(x.eventStatus||'')||/OnlineEventAttendanceMode/.test(x.eventAttendanceMode||''))continue;
    let a=x.location?.address||{},venue=s.venue||[x.location?.name,typeof a==='string'?a:a.streetAddress,typeof a==='string'?'':a.addressLocality||s.town].filter(Boolean).join(', '),d=dateTime(x.startDate,s.region);
    let link=x.url||x['@id'];if(!link)continue;
    if(s.id==='anacortes-rockfish'){
      const card=[...h.matchAll(/<article\b[^>]*class=["'][^"']*mec-event-article[^"']*["'][^>]*>([\s\S]*?)<\/article>/gi)].find(m=>m[1].includes(link));
      const start=card&&byClass(card[1],'mec-start-time')[0]; if(start)d.time=clock(start);
    }
    add({title:x.name,...d,venue,url:link,image:absolute(Array.isArray(x.image)?x.image[0]:x.image?.url||x.image,base),description:x.description});
  }
 }else if(s.kind==='surrey'){
  let dates=byClass(h,'smart-date--date'),times=byClass(h,'smart-date--time'),venue=clean(h.match(/icon-field--address[\s\S]{0,1500}?<div class=["']icon-field__item["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]);
  // Date strings have explicit years. Each repeated detail date must have its own published time.
  dates.forEach((d,i)=>add({title:h1(h),date:human(d),time:clock(times[i]),venue,url:base,image:og(h,base)}));
 }else if(s.kind==='anacortes'){
  let start=[...h.matchAll(/<span\b([^>]+)>/gi)].find(m=>attr(m[1],'itemprop')==='startDate');
  let loc=clean(h.match(/class=["'][^"']*gz-event-location[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i)?.[1]);
  add({title:h1(h),...dateTime(attr(start?.[1]||'','content'),s.region),venue:loc,url:base,image:og(h,base)});
 }else if(s.kind==='delta'){
  let dates=[...h.matchAll(/<span\b[^>]*class=["'][^"']*smart-date--date[^"']*["'][^>]*>\s*<time\b([^>]+)>/gi)];
  let venue=clean(h.match(/class=["'][^"']*field--name-field-(?:location|where|venue)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1])||'Delta, BC';
  dates.forEach(m=>add({title:h1(h),...dateTime(attr(m[1],'datetime'),s.region),venue,url:base,image:og(h,base)}));
 }else if(s.kind==='mission'){
  const dates=h.match(/id=["']upcoming-dates["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]||'';
  const venue=clean(h.match(/field--name-field-address[\s\S]{0,600}?<div class=["']field__item["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]);
  for(let m of dates.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi))add({title:h1(h),date:human(clean(m[1])),time:clock(clean(m[1])),venue,url:base,image:og(h,base)});
 }else if(s.kind==='langley'){
  let fields=byClass(h,'elementor-icon-list-text'),start=fields.find(v=>/^Start Time:/i.test(v)),date=fields.find(v=>human(v)&&!/^End Time:/i.test(v)),venue=fields.find(v=>/\b(?:Langley|Aldergrove)\b.*\bBC\b/i.test(v));
  // Preserve one actual start; never invent daily instances from date ranges.
  if(date&&!/[-–—]\s*(?:[A-Za-z]+\s+)?\d/.test(date))add({title:h1(h),date:human(date),time:clock(start),venue,url:base,image:og(h,base)});
  else if(date&&/\b20\d{2}[-–—]/.test(date))add({title:h1(h),date:human(date.split(/[-–—]/)[0]),time:clock(start),venue,url:base,image:og(h,base)});
 }
 return [...new Map(result.map(r=>[r.external_id,r])).values()];
}
async function get(url){let res=await fetch(url,{headers:{'User-Agent':'PNWEventsBot/2.0 (public calendar sync)'},signal:AbortSignal.timeout(14000)});if(!res.ok)throw Error('HTTP '+res.status);return (await res.text()).slice(0,5_000_000)}
async function pool(a,n,fn){let i=0,out=[];await Promise.all(Array.from({length:Math.min(n,a.length)},async()=>{while(i<a.length){let j=i++;try{out[j]=await fn(a[j])}catch(e){console.warn('Publisher detail skipped: '+e.message);out[j]=[]}}}));return out.flat()}
export async function fetchCommunityEvents(){
 let rows=await pool(COMMUNITY_SOURCES,3,async s=>{
  let today=localToday(s.region),r=[],failures=[],links=new Set(s.seeds||[]);
  for(const listing of [s.url,...(s.listingPages||[])]){
   try{const html=await get(listing);if(s.kind==='schema')r.push(...parseCommunity(s,html,listing,today));else linksFor(s,html).forEach(u=>links.add(u));}
   catch(e){failures.push(e);console.warn('Publisher '+s.name+' skipped: '+e.message);if(/HTTP (403|429)/.test(e.message))break;}
  }
  if(s.kind!=='schema'&&!failures.some(e=>/HTTP (403|429)/.test(e.message)))r.push(...await pool([...links].slice(0,30),3,async u=>{
    try{return parseCommunity(s,await get(u),u,today)}catch(e){failures.push(e);return []}
  }));
  if(!r.length&&s.fallback&&!failures.some(e=>/HTTP (403|429)/.test(e.message)))try{r=parseDeltaCards(s,await get(s.fallback),today)}catch(e){failures.push(e);console.warn('Publisher '+s.name+' alternate listing skipped: '+e.message)}
  reportSource('Community events',s,r,failures);console.log('v11.0 '+s.name+': '+r.length+' verified-date candidates');return r
 });
 return [...new Map(rows.map(r=>[r.external_id,r])).values()]
}
