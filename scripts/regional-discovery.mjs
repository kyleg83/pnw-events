// v10.8 source expansion. No APIs, credentials, fabricated occurrences, or paid services.
// v10.8.1: conservative, publisher-specific public HTML extraction and source health.
import { createHash } from 'node:crypto';
import { reportSource } from './source-health.mjs';
import { qualityReason } from './event-quality.mjs';
const WHATCOM = ['Lynden','Bellingham','Ferndale','Blaine','Everson','Nooksack','Sumas','Deming'];
const SKAGIT = ['Mount Vernon','Burlington','Anacortes','Sedro-Woolley','La Conner','Concrete','Hamilton','Lyman'];
const BC = ['Abbotsford','Aldergrove','Langley','Chilliwack','Mission','Surrey','White Rock','Delta','Richmond','New Westminster','Burnaby','Coquitlam','Port Coquitlam','Port Moody','Maple Ridge','Pitt Meadows','Vancouver','North Vancouver','West Vancouver'];
const src=(id,name,url,region,cities,detailPaths=[],extra={})=>({id,name,url,region,cities,detailPaths,...extra});
export const DISCOVERY_SOURCES = [
  src('whatcalendar','WhatCALENDAR (Whatcom Chambers)','https://whatcalendar.com/','US',WHATCOM,['/events/','/event/']),
  src('placemake-arts','Placemake Arts Northwest','https://placemakearts.org/events/','US',WHATCOM,['/event/']),
  src('whatcom-house','Whatcom House Events','https://whatcomhouse.com/events/','US',WHATCOM,['/events/','/event/']),
  src('ferndale-chamber','Ferndale Chamber of Commerce','https://business.ferndalewachamber.com/events/','US',WHATCOM,['/events/details/'],{chamber:true}),
  src('skagit-chamber','Skagit Valley Chamber of Commerce','https://business.skagitvalleychamber.com/events','US',SKAGIT,['/events/details/'],{chamber:true}),
  src('skagit-community-foundation','Skagit Community Foundation Calendar','https://www.skagitcf.org/calendar.html','US',SKAGIT,['/calendar/','/event/','/events/']),
  src('fraser-valley-events','Your Valley Community Events','https://yourvalley.ca/events/','BC',BC,['/events/'],{listingPages:['https://yourvalley.ca/events/this-weekend/']}),
  src('abbotsford-chamber','Abbotsford Chamber Community Calendar','https://business.abbotsfordchamber.com/events/Search','BC',['Abbotsford'],['/events/Details/']),
  src('metro-604','604 Now Metro Vancouver Events','https://604now.com/events/','BC',BC,['/event/','/events/']),
  src('metro-active','Active Vancouver Events','https://activevancouver.ca/events/','BC',BC,['/event/','/events/']),
  src('metro-yo','Yo! Vancouver Events','https://www.yovancouver.com/en/events','BC',BC,['/en/event/'],{listingPages:['vancouver','richmond','burnaby-new-westminster','surrey-white-rock','tri-cities','north-shore','delta-tsawwassen','langley','maple-ridge-pitt-meadows'].map(city=>'https://www.yovancouver.com/en/events/'+city)}),
  src('white-rock-tourism','Explore White Rock Events','https://explorewhiterock.com/featured-events/','BC',['White Rock'],['/event/','/events/'],{localVenue:true,listingPages:['https://explorewhiterock.com/events-calendar/']}),
  src('burnaby-city','City of Burnaby Events','https://www.burnaby.ca/recreation-and-arts/events','BC',['Burnaby'],['/recreation-and-arts/events/'],{localVenue:true,listingPages:['https://www.burnaby.ca/recreation-and-arts/events?page=1']}),
  src('pitt-meadows-city','City of Pitt Meadows Events','https://www.pittmeadows.ca/events','BC',['Pitt Meadows','Maple Ridge'],['/our-community/events/community-calendar/','/parks-recreation-and-culture/events/community-calendar/','/events/']),
  src('north-van-rec','North Vancouver Recreation & Culture','https://www.nvrc.ca/notices-events-blog/events-calendar','BC',['North Vancouver'],['/notices-events-blog/events/','/news-stories-events/','/programs-memberships/find-program/'],{localVenue:true,seeds:['https://www.nvrc.ca/programs-memberships/find-program/2-parent-participation-playtime-0-5yrs-ron-andrews-sunday-1030am','https://www.nvrc.ca/programs-memberships/find-program/lane-swim-ron-andrews-saturday-300-400pm','https://www.nvrc.ca/programs-memberships/find-program/leisure-lane-ron-andrews-sunday-900am-130pm']}),
  src('ridge-community','Maple Ridge/Pitt Meadows Community Services','https://www.comservice.bc.ca/events/list/','BC',['Maple Ridge','Pitt Meadows'],['/event/','/events/']),
  src('maple-ridge-downtown','Downtown Maple Ridge Events','https://members.downtownmapleridge.ca/events-calendar','BC',['Maple Ridge','Pitt Meadows'],['/events-calendar/Details/']),
  src('west-van-events','West Vancouver Events','https://westvancouver.com/events/','BC',['West Vancouver','North Vancouver','Vancouver'],['/events/'])
];
const strip=v=>String(v??'').replace(/<[^>]+>/g,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#(\d+);/g,(_,n)=>{try{return String.fromCodePoint(+n)}catch{return ''}}).replace(/&(?:nbsp|#160);/gi,' ').replace(/&(?:apos|#39|rsquo|#8217);/gi,"'").replace(/\s+/g,' ').trim();
const norm=v=>strip(v).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const attr=(s,key)=>s.match(new RegExp('(?:^|\\s)'+key+'\\s*=\\s*["\']([^"\']+)["\']','i'))?.[1]||'';
function absolute(v,base){try{if(typeof v!=='string'||!v.trim())return '';const u=new URL(v,base);if(!/^https?:$/.test(u.protocol))return '';u.hash='';for(const k of [...u.searchParams.keys()])if(/^(utm_|gclid|fbclid)/i.test(k))u.searchParams.delete(k);return u.href}catch{return ''}}
const host=u=>new URL(u).hostname.replace(/^www\./,'');
const today=region=>new Intl.DateTimeFormat('en-CA',{timeZone:region==='BC'&&Date.now()>=Date.parse('2026-03-08T10:00:00Z')?'Etc/GMT+7':'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function dateTime(value,region){
  const s=String(value??''),m=s.match(/^(20\d{2}-\d{2}-\d{2})(?:T(\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/);
  if(!m)return null;const d=new Date(m[1]+'T00:00:00Z');
  if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==m[1])return null;
  if(!m[2])return {date:m[1],time:'Check link'};
  if(+m[2]>23||+m[3]>59)return null;
  if(!m[4])return {date:m[1],time:m[2]+':'+m[3]};
  const stamp=new Date(s);if(!Number.isFinite(+stamp))return null;
  const z=region==='BC'&&+stamp>=Date.parse('2026-03-08T10:00:00Z')?'Etc/GMT+7':'America/Los_Angeles';
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(stamp).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
}
function townFrom(location,source){
  const explicit=norm(location.addressLocality), addr=norm([location.name,location.streetAddress,location.addressLocality].filter(Boolean).join(' '));
  const allowed=source.cities, universe=source.region==='BC'?BC:[...WHATCOM,...SKAGIT];
  const match=value=>[...universe].sort((a,b)=>b.length-a.length).find(c=>(' '+value+' ').includes(' '+norm(c)+' '));
  const aliases={'fort langley':'Langley','langley township':'Langley','township of langley':'Langley','city of langley':'Langley','aldergrove':'Aldergrove','ladner':'Delta','tsawwassen':'Delta','steveston':'Richmond','birch bay':'Blaine'};
  // Prefer exact physical municipality; never assume an event is in every covered city.
  const resolved=aliases[explicit]||match(explicit)||(!explicit?match(addr):'');
  if(resolved)return allowed.includes(resolved)?resolved:'';
  if(explicit)return '';
  return source.localVenue&&allowed.length===1&&location.name?allowed[0]:'';
}
function schemaNodes(html){
  const nodes=[];
  function visit(v){if(!v||typeof v!=='object')return;if(Array.isArray(v)){v.forEach(visit);return}
    if([v['@type']].flat().some(t=>typeof t==='string'&&/(?:^|\/)\w*Event$/i.test(t)))nodes.push(v);
    for(const [k,x] of Object.entries(v))if(!['location','organizer','offers','image','performer'].includes(k))visit(x);
  }
  for(const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi))try{visit(JSON.parse(m[1]))}catch{}
  return nodes;
}
function locationOf(x){
  const l=Array.isArray(x.location)?x.location[0]:x.location;
  if(!l)return {};
  if(typeof l==='string')return {name:l};
  if(/VirtualLocation/i.test(String(l['@type'])))return {};
  const a=l.address||{};
  if(typeof a==='string')return {name:l.name,streetAddress:a};
  return {name:l.name,...a};
}
const nonActivity=/\b(?:board of directors meeting|council meeting|committee meeting|office closure|office closed|registration opens|registration deadline|submit an event|membership drive|statutory holiday)\b/i;
function row(source,x,base,listingSet){
  if(/cancel|postpon|reschedul/i.test(String(x.eventStatus||''))||/OnlineEventAttendanceMode/i.test(String(x.eventAttendanceMode||'')))return null;
  const title=strip(x.name),d=dateTime(x.startDate,source.region),location=locationOf(x);
  if(source.id==='placemake-arts'&&x.endDate&&String(x.startDate).slice(0,10)!==String(x.endDate).slice(0,10))return null;
  if(!title||nonActivity.test(title)||!d||d.date<today(source.region))return null;
  const country=norm(typeof location.addressCountry==='object'?location.addressCountry.name:location.addressCountry),province=norm(location.addressRegion);
  if(source.region==='BC'&&(/^(us|usa|united states)$/.test(country)||/^(wa|washington)$/.test(province)))return null;
  if(source.region==='US'&&(/^(ca|canada)$/.test(country)||/^(bc|british columbia)$/.test(province)))return null;
  const town=townFrom(location,source);
  const venue=[location.name,location.streetAddress,location.addressLocality||town,location.addressRegion].filter(Boolean).join(', ');
  if(!town||!venue||(!location.name&&!location.streetAddress))return null;
  const link=absolute(x.url||x['@id'],base)||absolute(base,source.url);
  if(!link||listingSet.has(link)||/^mailto:/.test(link))return null;
  const rawImage=Array.isArray(x.image)?x.image[0]:x.image;
  const image=absolute(typeof rawImage==='string'?rawImage:rawImage?.url,base);
  const offers=Array.isArray(x.offers)?x.offers[0]:x.offers;
  const rawPrice=offers?.price??offers?.lowPrice;
  const price=rawPrice!==undefined&&rawPrice!==''&&Number.isFinite(+rawPrice)&&+rawPrice>=0?+rawPrice:0;
  const external_id='expanded-v108-'+source.id+'-'+createHash('sha256').update([link,norm(title),town,d.date,d.time].join('|')).digest('hex').slice(0,32);
  const result={external_id,title,town,area:source.region==='BC'?'BC (~90 min)':WHATCOM.includes(town)?'Whatcom County':'Skagit County',region:source.region,event_date:d.date,time:d.time,category:'Community',who:'All Ages',frequency:'one-time',price,drive_min:town==='Lynden'?5:25,match_score:90,source:source.name,source_group:'Cities & Tourism',social_platform:'',url:link,image_url:image,description:((rawPrice===undefined?'Price: Check publisher. ':'')+venue+'. '+strip(x.description)).slice(0,220),_venue:venue};
  return qualityReason(result)?null:result;
}
function chamberNode(html,base) {
  const date=[...html.matchAll(/<(?:span|meta|time)\b([^>]+)>/gi)].find(m=>attr(m[1],'itemprop')==='startDate');
  const loc=strip(html.match(/class=["'][^"']*gz-event-location[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i)?.[1]);
  const title=strip(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
  const startDate=attr(date?.[1]||'','content')||attr(date?.[1]||'','datetime');
  return title&&loc&&startDate?{name:title,startDate,location:{name:loc},url:base}:null;
}

// Each adapter is deliberately scoped to a publisher and a verified HTML format.
// No generic date guessing or expansion of a multi-day range.
const tagText=(html,tag)=>strip(html.match(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)</'+tag+'>','i'))?.[1]);
function classText(html,cls){
  const re=new RegExp('<(\\w+)\\b[^>]*class=["\x27][^"\x27]*\\b'+cls+'\\b[^"\x27]*["\x27][^>]*>([\\s\\S]*?)</\\1>','i');
  return strip(html.match(re)?.[2]);
}
const opening=(html,tag)=>html.match(new RegExp('<'+tag+'\\b([^>]+)>','i'))?.[1]||'';
const articles=html=>[...html.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/gi)];
const cityToken=(s,source)=>[...source.cities].sort((a,b)=>b.length-a.length).find(c=>(' '+norm(s)+' ').includes(' '+norm(c)+' '));
function clock(text){
  const m=String(text).match(/^(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\.?$/i);
  if(!m||+m[1]<1||+m[1]>12||+(m[2]||0)>59)return '';
  return String(+m[1]%12+(m[3].toLowerCase()==='p'?12:0)).padStart(2,'0')+':'+(m[2]||'00');
}
function cardNode(title,startDate,venue,city,url,image,description){
  return {name:title,startDate,location:{name:venue,address:{addressLocality:city}},url,image,description};
}
function htmlNodes(source,html,base,listingSet){
  const out=[];
  if(source.id==='metro-yo'){
    for(const [,attrs,a] of articles(html)){
      if(!/\bevent-card\b/.test(attr(attrs,'class')))continue;
      const title=tagText(a,'h3'), loc=classText(a,'event-location').split('·').map(strip);
      const date=attr(opening(a,'time'),'datetime'), url=attr(opening(a,'a'),'href'), image=attr(opening(a,'img'),'src');
      if(loc.length!==2||!source.cities.includes(loc[1])||!/^\/en\/event\//.test(url)||!loc[0])continue;
      out.push(cardNode(title,date,loc[0],loc[1],url,image,tagText(a,'p')));
    }
  }
  if(source.id==='whatcalendar'){
    for(const [,attrs,a] of articles(html)){
      const ym=attr(attrs,'class').match(/\bmec-toggle-(20\d{2})(\d{2})-/);
      if(!ym||!attr(attrs,'class').includes('mec-event-article'))continue;
      const day=classText(a,'mec-start-date-label').match(/^(\d{1,2})\s+([A-Za-z]{3})$/);
      if(!day||['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+ym[2]-1]!==day[2])continue;
      const title=tagText(a,'h3'), loc=classText(a,'mec-venue-details'), address=tagText(a,'address'), city=cityToken(loc,source)||(/\bKarate Church\b/i.test(loc)&&/519 E Maple St/i.test(address)&&/\bBellingham\b/i.test(title)?'Bellingham':'');
      const venue=loc.replace(address,'').trim(), time=clock(classText(a,'mec-start-time')), url=attr(opening(a,'a'),'href');
      if(!city||!venue||!time||!url)continue;
      const i=opening(a,'img');
      out.push(cardNode(title,ym[1]+'-'+ym[2]+'-'+day[1].padStart(2,'0')+'T'+time,venue,city,url,attr(i,'data-src')||attr(i,'src'),classText(a,'mec-event-description')));
    }
  }
  if(['burnaby-city','pitt-meadows-city'].includes(source.id)&&!listingSet.has(base)){
    const burnaby=source.id==='burnaby-city', title=tagText(html,'h1');
    const article=html.match(new RegExp('<article\\b[^>]*class=["\x27][^"\x27]*'+(burnaby?'node--type-rad-event':'node--type-event')+'[^"\x27]*["\x27][^>]*>([\\s\\S]*?)</article>','i'))?.[1]||'';
    if(!article||nonActivity.test(title))return out;
    // Burnaby nests a location article in the event; its first h2 is the venue.
    const venue=burnaby?tagText(article,'h2'):strip(article.match(/field--name-field-location[\s\S]*?class=["']field__item["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]);
    const city=burnaby?'Burnaby':cityToken(venue,source);
    if(!venue||!city)return out;
    const image=html.match(/<figure\b[^>]*class=["'][^"']*hero__figure[^"']*["'][^>]*>[\s\S]*?<img\b([^>]+)>/i)?.[1]||'';
    const dateBlock=article.match(/field--name-field-(?:rad-event-date|when)\b[\s\S]*?(?=<div\b[^>]*class=["'][^"']*field--name-field-(?:location|location-reference)|<\/aside>|$)/i)?.[0]||'';
    for(const m of dateBlock.matchAll(/<div\b[^>]*class=["']field__item["'][^>]*>\s*<time\b([^>]*)>/gi)){
      const dt=attr(m[1],'datetime');
      if(dt)out.push(cardNode(title,dt,venue,city,base,attr(image,'src'),''));
    }
  }
  if(source.id==='north-van-rec'&&!listingSet.has(base)&&new URL(base).pathname.startsWith('/programs-memberships/find-program/')){
    const title=tagText(html,'h1');
    const label=classText(html,'views-field-nothing').match(/^Date:\s*([A-Za-z]{3}) (\d{1,2}), (20\d{2})$/);
    const loc=classText(html,'views-field-field-pm-location').replace(/^Location:\s*/,'');
    if(label&&loc&&title){
      const mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(label[1])+1;
      const date=label[3]+'-'+String(mo).padStart(2,'0')+'-'+label[2].padStart(2,'0');
      for(const [,tr] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
        const d=classText(tr,'views-field-field-pm-date-1'),t=clock(classText(tr,'views-field-field-pm-date-2').split(/\s*[-–—]\s*/)[0]);
        const actual=new Date(date+'T00:00Z'),expected=Number.isFinite(+actual)&&new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',timeZone:'UTC'}).format(actual);
        if(mo&&expected===d&&t)out.push(cardNode(title,date+'T'+t,loc,'North Vancouver',base,'','Published recreation program date. Registration or fees may apply.'));
      }
    }
  }
  if(source.id==='metro-active'&&listingSet.has(base)){
    // The public upcoming list prints weekday + month/day. Require weekday agreement
    // and a unique matching occurrence within the next 180 days, never a date range.
    const now=today(source.region), end=new Date(now+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+180);
    for(const [,attrs,a] of articles(html)){
      if(!/\bevent-card\b/.test(attr(attrs,'class')))continue;
      const d=classText(a,'event-date-text').match(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})$/);
      const time=clock(classText(a,'event-time-text')),city=classText(a,'location-tag'),venue=tagText(a,'h4');
      if(!d||!time||!source.cities.includes(city)||!venue||/various locations/i.test(venue))continue;
      const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(d[2])+1;
      const dates=[+now.slice(0,4),+now.slice(0,4)+1].map(y=>y+'-'+String(month).padStart(2,'0')+'-'+d[3].padStart(2,'0')).filter(day=>{
        const t=new Date(day+'T00:00:00Z');return Number.isFinite(+t)&&t.toISOString().slice(0,10)===day&&day>=now&&t<=end&&['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][t.getUTCDay()]===d[1];
      });
      if(dates.length!==1)continue;
      out.push(cardNode(tagText(a,'h3'),dates[0]+'T'+time,venue,city,attr(opening(a,'a'),'href'),attr(opening(a,'img'),'src'),''));
    }
  }
  return out;
}
function calendarTemplateNodes(source,html,base,listingSet){
  if(listingSet.has(base))return [];
  const out=[];
  for(const m of html.matchAll(/<a\b([^>]+)>/gi)){
    let u;try{u=new URL(attr(m[1],'href').replace(/&amp;/gi,'&'),base)}catch{continue}
    if(!['www.google.com','calendar.google.com'].includes(u.hostname)||!u.pathname.startsWith('/calendar/event')||u.searchParams.get('action')!=='TEMPLATE')continue;
    const date=u.searchParams.get('dates')?.split('/'),name=u.searchParams.get('text'),venue=u.searchParams.get('location');
    // Exact date-only or same-day timed entries. A continuous multi-day range is not a schedule.
    if(!date||!name||!venue||date.length!==2||date.some(d=>!/^20\d{6}(?:T\d{6}Z?)?$/.test(d)))continue;
    if(date[0].slice(0,8)!==date[1].slice(0,8))continue;
    const raw=date[0],d=raw.slice(0,4)+'-'+raw.slice(4,6)+'-'+raw.slice(6,8)+(raw.includes('T')?'T'+raw.slice(9,11)+':'+raw.slice(11,13)+':'+raw.slice(13,15)+(raw.endsWith('Z')?'Z':''):'');
    if(raw.includes('T')&&!raw.endsWith('Z')&&!/^(?:America\/(?:Vancouver|Los_Angeles)|US\/Pacific)$/.test(u.searchParams.get('ctz')||''))continue;
    const city=cityToken(venue,source);
    if(city)out.push(cardNode(name,d,venue,city,base,'','Publisher calendar export; confirm details at source.'));
  }
  return out;
}
export function parseDiscoveryPage(source,html,base=source.url){
  return parse(source,html,base,new Set([source.url,...(source.listingPages||[])].map(u=>absolute(u,source.url))));
}

function parse(source,html,base,listingSet){
  const nodes=schemaNodes(html);
  if(source.id==='whatcalendar'){
    // MEC's JSON-LD does not carry the city or exact start time for many events.
    // Prefer verified visible occurrences for this publisher, with schema as fallback.
    const visible=htmlNodes(source,html,base,listingSet);
    if(visible.length)return visible.map(x=>row(source,x,base,listingSet)).filter(Boolean);
  }
  if(!nodes.length)nodes.push(...htmlNodes(source,html,base,listingSet));
  if(source.chamber&&!nodes.length&&!listingSet.has(base)){const x=chamberNode(html,base);if(x)nodes.push(x)}
  const parsed=nodes.map(x=>row(source,x,base,listingSet)).filter(Boolean);
  return parsed.length?parsed:calendarTemplateNodes(source,html,base,listingSet).map(x=>row(source,x,base,listingSet)).filter(Boolean);
}
function details(source,html,base,listingSet){
  const out=new Set();
  for(const a of html.matchAll(/<a\b([^>]+)>/gi)){
    const u=absolute(attr(a[1],'href'),base);if(!u||listingSet.has(u))continue;
    const p=new URL(u);if(host(u)!==host(source.url)||!source.detailPaths.some(path=>p.pathname.toLowerCase().startsWith(path.toLowerCase())&&p.pathname.length>path.length))continue;
    if(/\/(?:category|tag|page|search|calendar|list|submit|add-event|this-weekend|today)(?:\/|$)/i.test(p.pathname))continue;
    if(source.id==='pitt-meadows-city'&&/council-meeting|committee-meeting|statutory-holiday/i.test(p.pathname))continue;
    out.add(u);
    if(out.size>=20)break;
  }
  return [...out];
}
async function get(url){
  const res=await fetch(url,{headers:{'User-Agent':'PNWEventsBot/2.0 (public calendar sync)'},signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error('HTTP '+res.status);
  const reader=res.body?.getReader();if(!reader)return '';
  const decoder=new TextDecoder();let html='',size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>3_000_000)throw Error('Publisher page exceeds size limit');html+=decoder.decode(value,{stream:true})}return html+decoder.decode()}
  finally{await reader.cancel().catch(()=>{})}
}
async function pool(items,limit,fn){let i=0;const out=[];await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length){const j=i++;try{out[j]=await fn(items[j])}catch(e){console.warn('v10.8 publisher skipped: '+e.message);out[j]=[]}}}));return out.flat()}
export async function fetchDiscoveryEvents(){
  const rows=await pool(DISCOVERY_SOURCES,3,async source=>{
    const list=[source.url,...(source.listingPages||[])].map(u=>absolute(u,source.url)),listingSet=new Set(list),links=new Set(source.seeds||[]),found=[],failures=[];let successful=0;
    for(const url of list){try{const html=await get(url);successful++;found.push(...parse(source,html,url,listingSet));details(source,html,url,listingSet).forEach(u=>links.add(u))}
      catch(e){failures.push(e.message);console.warn(source.name+' listing skipped: '+e.message);if(/HTTP (403|429)/.test(e.message))break}}
    const additional=await pool((failures.some(x=>/HTTP (403|429)/.test(x))?[]:found.length&&['metro-yo','metro-active','whatcalendar'].includes(source.id)?[]:[...links].slice(0,20)),2,async url=>{try{return parse(source,await get(url),url,listingSet)}catch(e){failures.push(e.message);return []}});
    found.push(...additional);
    const count=new Set(found.map(r=>r.external_id)).size;
    reportSource('Regional discovery',source,found,failures,{listingPages:successful,detailLinks:links.size});
    console.log('v10.8.1 '+source.name+': '+count+' structured candidates');
    return found;
  });
  return [...new Map(rows.map(r=>[r.external_id,r])).values()];
}
export const DISCOVERY_PREFERENCES=DISCOVERY_SOURCES.map(s=>({id:'expanded-v108-'+s.id,name:s.name,url:s.url,group:'Cities & Tourism',town:s.cities.length===1?s.cities[0]:'Regional',enabled:true,cloudOnly:true}));
