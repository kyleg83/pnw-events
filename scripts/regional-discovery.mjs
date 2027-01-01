// v10.8 source expansion. No APIs, credentials, fabricated occurrences, or paid services.
// Listing URLs are publicly documented sources; ingestion has not been live-tested.
import { createHash } from 'node:crypto';
import { qualityReason } from './event-quality.mjs';
const WHATCOM = ['Lynden','Bellingham','Ferndale','Blaine','Everson','Nooksack','Sumas','Deming'];
const SKAGIT = ['Mount Vernon','Burlington','Anacortes','Sedro-Woolley','La Conner','Concrete','Hamilton','Lyman'];
const BC = ['Abbotsford','Aldergrove','Langley','Chilliwack','Mission','Surrey','White Rock','Delta','Richmond','New Westminster','Burnaby','Coquitlam','Port Coquitlam','Port Moody','Maple Ridge','Pitt Meadows','Vancouver','North Vancouver','West Vancouver'];
const src=(id,name,url,region,cities,detailPaths=[],extra={})=>({id,name,url,region,cities,detailPaths,...extra});
export const DISCOVERY_SOURCES = [
  src('whatcalendar','WhatCALENDAR (Whatcom Chambers)','https://whatcalendar.com/','US',WHATCOM,['/events/','/event/']),
  src('whatcom-house','Whatcom House Events','https://whatcomhouse.com/events/','US',WHATCOM,['/events/','/event/']),
  src('ferndale-chamber','Ferndale Chamber of Commerce','https://business.ferndale-chamber.com/events/calendar/','US',WHATCOM,['/events/details/'],{chamber:true}),
  src('skagit-chamber','Skagit Valley Chamber of Commerce','https://business.skagitvalleychamber.com/events','US',SKAGIT,['/events/details/'],{chamber:true}),
  src('skagit-community-foundation','Skagit Community Foundation Calendar','https://www.skagitcf.org/calendar.html','US',SKAGIT,['/calendar/','/event/','/events/']),
  src('fraser-valley-events','Your Valley Community Events','https://yourvalley.ca/events/','BC',BC,['/events/'],{listingPages:['https://yourvalley.ca/events/this-weekend/']}),
  src('abbotsford-chamber','Abbotsford Chamber Community Calendar','https://business.abbotsfordchamber.com/events/Search','BC',['Abbotsford'],['/events/Details/']),
  src('metro-604','604 Now Metro Vancouver Events','https://604now.com/events/','BC',BC,['/event/','/events/']),
  src('metro-active','Active Vancouver Events','https://activevancouver.ca/events/','BC',BC,['/event/','/events/']),
  src('metro-yo','Yo! Vancouver Events','https://www.yovancouver.com/en/events','BC',BC,['/en/events/']),
  src('white-rock-tourism','Explore White Rock Events','https://explorewhiterock.com/featured-events/','BC',['White Rock'],['/event/','/events/'],{localVenue:true}),
  src('burnaby-city','City of Burnaby Events','https://www.burnaby.ca/recreation-and-arts/events','BC',['Burnaby'],['/recreation-and-arts/events/'],{localVenue:true,listingPages:['https://www.burnaby.ca/recreation-and-arts/events?page=1']}),
  src('pitt-meadows-city','City of Pitt Meadows Events','https://www.pittmeadows.ca/events','BC',['Pitt Meadows'],['/events/'],{localVenue:true}),
  src('north-van-rec','North Vancouver Recreation & Culture','https://www.nvrc.ca/notices-events-blog/events-calendar','BC',['North Vancouver'],['/notices-events-blog/events/','/news-stories-events/'],{localVenue:true}),
  src('ridge-community','Maple Ridge/Pitt Meadows Community Services','https://www.comservice.bc.ca/events/list/','BC',['Maple Ridge','Pitt Meadows'],['/event/','/events/']),
  src('maple-ridge-downtown','Downtown Maple Ridge Events','https://members.downtownmapleridge.ca/events-calendar','BC',['Maple Ridge','Pitt Meadows'],['/events-calendar/Details/']),
  src('west-van-events','West Vancouver Events','https://westvancouver.com/events/','BC',['West Vancouver','North Vancouver','Vancouver'],['/events/'])
];
const strip=v=>String(v??'').replace(/<[^>]+>/g,' ').replace(/&amp;/gi,'&').replace(/&(?:nbsp|#160);/gi,' ').replace(/&(?:apos|#39|rsquo|#8217);/gi,"'").replace(/\s+/g,' ').trim();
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
const nonActivity=/\b(?:board of directors meeting|council meeting|committee meeting|office closure|office closed|registration opens|registration deadline|submit an event|membership drive)\b/i;
function row(source,x,base,listingSet){
  if(/cancel|postpon|reschedul/i.test(String(x.eventStatus||''))||/OnlineEventAttendanceMode/i.test(String(x.eventAttendanceMode||'')))return null;
  const title=strip(x.name),d=dateTime(x.startDate,source.region),location=locationOf(x);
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
function parse(source,html,base,listingSet){
  const nodes=schemaNodes(html);
  if(source.chamber&&!nodes.length&&!listingSet.has(base)){const x=chamberNode(html,base);if(x)nodes.push(x)}
  return nodes.map(x=>row(source,x,base,listingSet)).filter(Boolean);
}
function details(source,html,base,listingSet){
  const out=new Set();
  for(const a of html.matchAll(/<a\b([^>]+)>/gi)){
    const u=absolute(attr(a[1],'href'),base);if(!u||listingSet.has(u))continue;
    const p=new URL(u);if(host(u)!==host(source.url)||!source.detailPaths.some(path=>p.pathname.toLowerCase().startsWith(path.toLowerCase())&&p.pathname.length>path.length))continue;
    if(/\/(?:category|tag|page|search|calendar|list|submit|add-event|this-weekend|today)(?:\/|$)/i.test(p.pathname))continue;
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
    const list=[source.url,...(source.listingPages||[])].map(u=>absolute(u,source.url)),listingSet=new Set(list),links=new Set(),found=[];
    for(const url of list){try{const html=await get(url);found.push(...parse(source,html,url,listingSet));details(source,html,url,listingSet).forEach(u=>links.add(u))}
      catch(e){console.warn(source.name+' listing skipped: '+e.message)}}
    const additional=await pool([...links].slice(0,20),2,async url=>parse(source,await get(url),url,listingSet));
    found.push(...additional);
    console.log('v10.8 '+source.name+': '+found.length+' structured candidates');
    return found;
  });
  return [...new Map(rows.map(r=>[r.external_id,r])).values()];
}
export const DISCOVERY_PREFERENCES=DISCOVERY_SOURCES.map(s=>({id:'expanded-v108-'+s.id,name:s.name,url:s.url,group:'Cities & Tourism',town:s.cities.length===1?s.cities[0]:'Regional',enabled:true,cloudOnly:true}));
