import {reportSource} from './source-health.mjs';
// Public publisher calendars; no paid API requests, credentials or dependencies.
import { createHash } from 'node:crypto';
const WHATCOM=['Lynden','Bellingham','Ferndale','Blaine','Everson','Nooksack','Sumas','Deming'];
const SKAGIT=['Mount Vernon','Burlington','Anacortes','Sedro-Woolley','La Conner','Concrete','Hamilton','Lyman'];
const BC=['Abbotsford','Aldergrove','Langley','Chilliwack','Mission','Surrey','White Rock','Delta','Richmond','New Westminster','Burnaby','Coquitlam','Port Coquitlam','Port Moody','Maple Ridge','Pitt Meadows','Vancouver','North Vancouver','West Vancouver'];
const US=[...WHATCOM,...SKAGIT];
const SPORTS='Races, Cycling & Sports', ARTS='Theater & Comedy';
const RACE='Races & Running', THEATER='Theater & Performing Arts', COMEDY='Comedy & Improv', CYCLE='Cycling & Mountain Biking', SPORT='Community Sports', SCHOOL='School & College Performances';
const src=(id,name,url,type,category,country,cities,extra={})=>({id,name,url,type,category,country,cities,group:[RACE,CYCLE,SPORT].includes(category)?SPORTS:category===SCHOOL?'Local Colleges':ARTS,...extra});
export const EXPANDED_SOURCES=[
 src('mona-museum','Museum of Northwest Art Events','https://www.monamuseum.org/events','sqsp','Music & Arts','US',['La Conner'],{venue:'Museum of Northwest Art, 121 1st Street, La Conner, WA',fixedCategory:'Music & Arts',group:'Cities & Tourism',physicalVenue:true}),
 src('concrete-theatre','Concrete Theatre','https://concrete-theatre.com/movies','concrete',THEATER,'US',['Concrete'],{venue:'Historic Concrete Theatre, 45920 Main Street, Concrete, WA',fixedCategory:THEATER}),
 src('firehouse-arts','FireHouse Arts & Events Center','https://firehouse-aec.com/events','sqsp',THEATER,'US',['Bellingham'],{venue:'FireHouse Arts & Events Center, Bellingham, WA',fixedCategory:THEATER,filter:'theatre|theater|concert|jazz|music|dance|performance|ensemble'}),
 src('gbrc-races','Greater Bellingham Running Club','https://www.gbrc.net/events-calendar/','gbrc',RACE,'US',WHATCOM,{fixedCategory:RACE}),
 src('langley-minor-hockey','Langley Minor Hockey Association','https://www.langleyminorhockey.ca/calendar-1','sqsp',SPORT,'CA',['Langley'],{venue:'Langley, BC',fixedCategory:SPORT,filter:'tournament|Langley Cup',rangeOnly:true}),
 src('chilliwack-minor-hockey','Chilliwack Minor Hockey Association','https://chilliwackminorhockey.msa4.rampinteractive.com/content/home-tournaments','hockey_ranges',SPORT,'CA',['Chilliwack'],{venue:'Chilliwack, BC',fixedCategory:SPORT}),
 src('onstage-school-theatre','OnStage Direct – Secondary School Theatre','https://www.onstagedirect.com/buy/main-info.action','school_ticket',SCHOOL,'CA',BC,{group:'High Schools',fixedCategory:SCHOOL,pattern:'/buy/event_info.action'}),
 src('lchs-performances','Lynden Christian High School','https://www.lyncs.org/calendar/','lchs_performances',SCHOOL,'US',['Lynden'],{group:'High Schools',fixedCategory:SCHOOL,venue:'Lynden Christian High School, Lynden, WA'}),
 src('lincoln-theatre','Lincoln Theatre','https://lincolntheatre.org/calendar','lincoln_calendar',THEATER,'US',['Mount Vernon'],{venue:'Lincoln Theatre, Mount Vernon, WA',fixedCategory:THEATER}),
 src('anacortes-community-theatre','Anacortes Community Theatre','https://acttheatre.com/current-shows/','act_runs',THEATER,'US',['Anacortes'],{venue:'Anacortes Community Theatre, Anacortes, WA',fixedCategory:THEATER}),
 src('skagit-race-calendar','Skagit Race Calendar','https://skagitracecalendar.com/','race_list',RACE,'US',US),
 src('runguides-vancouver','RunGuides Vancouver','https://www.runguides.com/vancouver/runs','schema',RACE,'CA',BC),
 src('bc-athletics-races','BC Athletics','https://www.bcathletics.org/CalendarResults/','bc_races',RACE,'CA',BC),
 src('claire-theatre','The Claire Theatre','https://theclaire.org/on-stage-new','claire',THEATER,'US',['Lynden'],{ticketUrl:'https://theclaire.ludus.com/index.php',venue:'The Claire Theatre, 655 Front Street #13, Lynden, WA',fixedCategory:THEATER}),
 src('mount-baker-theatre','Mount Baker Theatre','https://www.mountbakertheatre.com/events-tickets/','mbt',THEATER,'US',['Bellingham'],{venue:'Mount Baker Theatre, 104 N Commercial St, Bellingham, WA'}),
 src('whatcomtalk-arts','WhatcomTalk Events','https://www.whatcomtalk.com/bellingham-events/list/','schema',THEATER,'US',US,{classifyOnly:true,group:'Cities & Tourism'}),
 src('upfront-theatre','The Upfront Theatre','https://www.theupfront.com/tickets','details',COMEDY,'US',['Bellingham'],{pattern:'/event-details/',venue:'The Upfront Theatre, Bellingham, WA'}),
 src('cycling-bc','Cycling BC','https://cyclingbc.net/events/list/','schema',CYCLE,'CA',BC,{pagination:true}),
 src('massey-theatre','Massey Theatre','https://www.masseytheatre.com/venue/massey-theatre/','ics_export',THEATER,'CA',BC,{feed:'https://www.masseytheatre.com/venue/massey-theatre/?ical=1&tribe_display='}),
 src('chilliwack-cultural-centre','Chilliwack Cultural Centre','https://chilliwackculturalcentre.ca/whats-on','chilliwack',THEATER,'CA',['Chilliwack'],{venue:'Chilliwack Cultural Centre, 9201 Corbould Street, Chilliwack, BC',api:'https://system.spektrix.com/chilliwackculturalcentre/api/v3/'}),
 src('gallery7-theatre','Gallery 7 Theatre','https://www.gallery7theatre.com/2026-2027-theatre-season','gallery',THEATER,'CA',['Abbotsford'],{venue:'Gallery 7 Theatre, Abbotsford, BC'}),
 src('vancouver-comedy-calendar','NextSet Vancouver Comedy Calendar','https://comedycalendar.ca/vancouver/','comedy_cards',COMEDY,'CA',['Vancouver']),
 src('wwu-theatre','WWU Theatre Performances','https://cfpa.wwu.edu/theatre/performances','wwu_theatre',SCHOOL,'US',['Bellingham'],{venue:'Western Washington University, Bellingham, WA'}),
 src('wwu-men-basketball','WWU Vikings Athletics','https://wwuvikings.com/sports/mens-basketball/schedule/2026-27?grid=true','sports_table',SPORT,'US',['Bellingham'],{sport:"Men's Basketball"}),
 src('wwu-women-basketball','WWU Vikings Athletics','https://wwuvikings.com/sports/womens-basketball/schedule/2026-27?grid=true','sports_table',SPORT,'US',['Bellingham'],{sport:"Women's Basketball"}),
 src('whatcom-mtb','Whatcom Mountain Bike Coalition','https://www.wmbcmtb.org/events','details',CYCLE,'US',WHATCOM,{pattern:'/event-details/'}),
 src('fraser-valley-mtb','Fraser Valley Mountain Bike Association','https://fvmba.com/events/','schema',CYCLE,'CA',BC),
];
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const pad=n=>String(n).padStart(2,'0');
const text=s=>String(s??'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&(?:amp|#38);/gi,'&').replace(/&(?:quot|#34);/gi,'"').replace(/&(?:apos|#39|#039|rsquo);/gi,"'").replace(/&nbsp;|&#160;/gi,' ').replace(/&#x([\da-f]+);|&#(\d+);/gi,(_,h,d)=>{try{return String.fromCodePoint(h?parseInt(h,16):Number(d))}catch{return ''}}).replace(/\s+/g,' ').trim();
const url=(x,base)=>{try{const u=new URL(String(x||''),base);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}};
const hash=(...p)=>createHash('sha256').update(p.join('|')).digest('hex').slice(0,32);
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const pacific=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function timeText(s) {const m=String(s||'').match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?!\w)/i); if(!m)return 'Check link';return Number(m[1])+':'+(m[2]||'00')+' '+m[3][0].toUpperCase()+'M'}
function validDate(y,m,d) {const dt=y+'-'+pad(m)+'-'+pad(d), x=new Date(dt+'T00:00:00Z');return !Number.isNaN(+x)&&x.toISOString().slice(0,10)===dt?dt:'';}
function humanDate(s) {const m=String(s||'').match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember|t)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:\s*[-–—]\s*\d{1,2})?,?\s+(20\d{2})\b/i);return m?validDate(m[3],months.indexOf(m[1].slice(0,3).toLowerCase())+1,+m[2]):'';}
function isoDate(s) {
 const m=String(s||'').match(/^(20\d{2})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/);
 if(!m)return null;const date=validDate(m[1],+m[2],+m[3]);if(!date)return null;
 if(m[4]===undefined)return {date,time:'Check link'};
 if(+m[4]>23||+m[5]>59)return null;
 if(m[6]) {const d=new Date(s);if(!Number.isFinite(+d))return null;const ds=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);return {date:ds,time:new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit',hour12:true}).format(d)};}
 return {date,time:(+m[4]%12||12)+':'+m[5]+' '+(+m[4]<12?'AM':'PM')};
}
function cityIn(s,cities) {let n=' '+norm(s)+' ';return [...cities].sort((a,b)=>b.length-a.length).find(c=>n.includes(' '+norm(c)+' '))||'';}
function classify(title,description,base,strict=false) {const t=norm(title+' '+description);
 if(/\b(comedy|comedian|stand up|improv|improvised|comic showcase)\b/.test(t))return COMEDY;
 if(/\b(mountain bik(?:e|ing)|cycling|cyclocross|gravel ride|bike race|bmx|criterium|bicycle|group ride|granfondo)\b/.test(t))return CYCLE;
 if(/\b(5k|10k|15k|25k|marathon|half marathon|trail run|running race|fun run|foot race|road run|polar dip|run walk)\b/.test(t))return RACE;
 if(/\b(basketball|baseball|softball|soccer|hockey|lacrosse|volleyball|wrestling|football|athletic tournament)\b/.test(t))return SPORT;
 if(/\b(playwright|theatre|theater|musical|stage play|stage production|ballet|opera|drama|performing arts|stage reading|stage performance|live performance)\b/.test(t))return base===SCHOOL?SCHOOL:THEATER;
 return strict?'':base;
}
function row(source,e,today=pacific()) {
 if(!e?.date||e.date<today||!e.title||!e.url||/\bcancell?ed\b/i.test(e.title)||/\b(?:online only|virtual only)\b/i.test(e.location||''))return null;
 const town=e.town||cityIn(e.location,source.cities)||(source.venue&&source.cities.length===1?source.cities[0]:'');
 if(!source.cities.includes(town))return null;
 const title=text(e.title), location=text(e.location||source.venue||'');
 const category=source.fixedCategory||classify(title,e.description,source.category,source.classifyOnly);
 if(!category)return null;
 const image=e.image?url(e.image,source.url):'';
 const price=e.price!==null&&e.price!==undefined&&e.price!==''&&Number.isFinite(+e.price)&&+e.price>=0?+e.price:0;
 const note=e.price===null||e.price===undefined||e.price===''?'Price: Check publisher. ': '';
 return {external_id:'expanded-'+source.id+'-'+hash(norm(title),town,e.date,e.time||'Check link',norm(location)),
 title,town,area:source.country==='CA'?'BC (~90 min)':WHATCOM.includes(town)?'Whatcom County':'Skagit County',region:source.country==='CA'?'BC':'US',event_date:e.date,time:e.time||'Check link',category,who:/\b21\+|\b19\+|\b18\+/.test(title)?'Adults':'All Ages',frequency:'one-time',price,drive_min:town==='Lynden'?5:25,match_score:90,source:source.name,source_group:source.group,social_platform:'',url:e.url,image_url:image,description:text(note+location+'. '+(e.description||'')).slice(0,220),_venue:location};
}
function htmlAttr(s,name) {return s.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*["\']([^"\']*)["\']','i'))?.[1]||''}
function tagByClass(s,cls,tag='(?:span|p|div|h[1-6]|a)') {const m=s.match(new RegExp('<('+tag+')\\b[^>]*class=["\'][^"\']*\\b'+cls+'\\b[^"\']*["\'][^>]*>([\\s\\S]*?)<\\/\\1>','i'));return m?text(m[2]):'';}
function links(s,base,pattern) {const set=new Set();for(const m of s.matchAll(/<a\b([^>]*?)>/gi)){const v=url(text(htmlAttr(m[1],'href')),base);try{if(v&&new URL(v).hostname===new URL(base).hostname&&new URL(v).pathname.startsWith(pattern)&&(new URL(v).pathname!==pattern||new URL(v).search)){const u=new URL(v);u.hash='';set.add(u.href)}}catch{}}return [...set];}
function schemaNodes(html) {const out=[];function visit(v){if(!v||typeof v!=='object')return;if(Array.isArray(v)){v.forEach(visit);return;}const ts=[v['@type']].flat();if(ts.some(t=>typeof t==='string'&&/(?:^|\/)\w*Event$/i.test(t)))out.push(v); for(const [k,a] of Object.entries(v))if(!['location','organizer','offers','image'].includes(k))visit(a);}
 for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{visit(JSON.parse(m[1]))}catch{}}return out;}
function schemaRows(source,html,base,today) {return schemaNodes(html).map(x=>{
 if(/cancel|postpon|reschedul/i.test(x.eventStatus||'')||/OnlineEventAttendanceMode/i.test(x.eventAttendanceMode||''))return null;
 const dt=isoDate(x.startDate);if(!dt||!x.name)return null;const l=Array.isArray(x.location)?x.location[0]:x.location||{},a=l.address||{},addr=typeof a==='string'?a:[a.streetAddress,a.addressLocality,a.addressRegion,a.postalCode,a.addressCountry].filter(Boolean).join(', ');
 if(source.country==='CA'&&/\b(?:United States|USA|Washington)\b/i.test(addr)||source.country==='US'&&/\b(?:Canada|British Columbia)\b/i.test(addr))return null;
 const location=[l.name,addr].filter(Boolean).join(', ');const stated=typeof a==='object'?a.addressLocality:'';const town=stated?cityIn(stated,source.cities):cityIn(location,source.cities);if(stated&&!town)return null;
 if(source.cities.length>1&&!town)return null;
 const i=Array.isArray(x.image)?x.image[0]:x.image, im=typeof i==='string'?i:i?.url;
 const o=Array.isArray(x.offers)?x.offers[0]:x.offers;const price=o?.lowPrice??o?.price;
 return row(source,{title:x.name,...dt,town,location,description:text(x.description),url:url(x.url||base,base),image:im,price},today);
 }).filter(Boolean);}
function raceRows(source,html,today) {return [...html.matchAll(/<div\b[^>]*class=["'][^"']*\braceentry\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)].map(m=>{const s=m[1],title=tagByClass(s,'racename'),town=cityIn(tagByClass(s,'racecity'),source.cities),date=humanDate(tagByClass(s,'racedate')),time=timeText(tagByClass(s,'starttime')),href=htmlAttr(s.match(/<a\b([^>]*?)>/i)?.[1]||'','href');return row(source,{title,town,date,time,location:[tagByClass(s,'racelocation'),town,'WA'].filter(Boolean).join(', '),description:tagByClass(s,'distance'),url:url(href,source.url)},today)}).filter(Boolean);}
function bcRaceRows(source,html,today){const out=[];for(const m of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){const cells=[...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(a=>a[1]);if(cells.length<3)continue;const info=cells[2],a=info.match(/<a\b([^>]*href=["'][^"']*\/CalendarResults\/Event\/[^"']+["'][^>]*)>([\s\S]*?)<\/a>/i),parts=info.split(/<br\s*\/?\s*>/i).map(text);if(!a||parts.length<3||!/Road Running|X-Country\/Trail|Race Walk|Cross Country|Track & Field/i.test(parts[2]))continue;const location=parts[1],town=/\bSteveston\b/i.test(location)?'Richmond':cityIn(location,source.cities);if(!town)continue;const date=humanDate(text(cells[1]));out.push(row(source,{title:text(a[2]),date,time:'Check link',town,location,url:url(text(htmlAttr(a[1],'href')),source.url),description:parts[2]},today));}return out.filter(Boolean);}
function tableRows(source,html,today){const out=[];for(const m of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){const c=[...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>text(x[1]));if(c.length<5||!/^home$/i.test(c[2])||!c[4].includes('Bellingham'))continue;const title='WWU '+source.sport+' vs '+c[3],date=humanDate(c[0]),time=timeText(c[1]);out.push(row(source,{title,date,time,town:'Bellingham',location:c[4],url:source.url,description:'Western Washington University home game'},today));}return out.filter(Boolean);}
function campusRows(source,html,today){const out=[];for(const m of html.matchAll(/<div\s+class=["']card["'][^>]*>([\s\S]*?)(?=<div\s+class=["']card["']|$)/gi)){const s=m[1],a=s.match(/<a\b([^>]*href=["'][^"']*\/event\/[^"']+["'][^>]*)>([\s\S]*?)<\/a>/i);if(!a)continue;const title=text(a[2]),link=url(text(htmlAttr(a[1],'href')),source.url),image=htmlAttr(s.match(/<img\b([^>]*?)>/i)?.[1]||'','src');for(const d of s.matchAll(/<div\b[^>]*class=["'][^"']*\bviews-row\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)){const line=text(d[1]),date=humanDate(line),time=timeText(line);if(time==='Check link')continue;out.push(row(source,{title,date,time,location:source.venue,url:link,image},today));}}return out.filter(Boolean);}
function comedyRows(source,html,today){const out=[];for(const m of html.matchAll(/<a\b([^>]*class=["'][^"']*\bnextset-card-link\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi)){const link=url(text(htmlAttr(m[1],'href')),source.url),s=m[2],title=tagByClass(s,'nextset-card-title'),d=link.match(/(20\d{2}-\d{2}-\d{2})(?:-|\/)/),venue=tagByClass(s,'nextset-card-venue');if(!d||!venue)continue;const image=htmlAttr(s.match(/<img\b([^>]*?)>/i)?.[1]||'','src');for(const t of s.matchAll(/<span\b[^>]*class=["'][^"']*\bnextset-card-time\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi)){const time=timeText(text(t[1]));out.push(row(source,{title,date:d[1],time,town:'Vancouver',location:venue+', Vancouver, BC',url:link,image},today));}}return out.filter(Boolean);}

function theatreDates(stamp){return [...String(stamp).matchAll(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember|t)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2},?\s+20\d{2}(?:\s*[-–—]?\s*\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?))?/gi)].map(m=>({date:humanDate(m[0]),time:timeText(m[0])})).filter(x=>x.date);}
function mbtDetails(source,html,base,today){
 const title=tagByClass(html,'c-masthead__title'),stamp=tagByClass(html,'c-masthead__time');
 if(!title||!stamp)return [];const image=html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1]||'';
 return theatreDates(stamp).map(dt=>row(source,{title,...dt,location:source.venue,url:base,image},today)).filter(Boolean);
}
function mbtCards(source,html,today){
 const out=[];
 for(const m of html.matchAll(/<a\b([^>]*class=["'][^"']*\bc-col-card__link\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>([\s\S]*?)(?=<a\b[^>]*class=["'][^"']*\bc-col-card__link\b|$)/gi)){
  const link=url(text(htmlAttr(m[1],'href')),source.url),title=text(m[2]),stamp=tagByClass(m[3],'c-col-card__time');
  if(!link||!title||!stamp||!new URL(link).pathname.match(/^\/events-tickets\/[^/]+\/?$/))continue;
  const date=rangedDate(stamp.replace(/&(?:ndash|mdash);/gi,'–')),img=m[3].match(/<img\b([^>]*?)>/i)?.[1]||'',image=htmlAttr(img,'data-src')||htmlAttr(img,'src');
  // Listing date is only a run opening; details provide exact dates whenever available.
  if(date)out.push(row(source,{title,date,time:'Check link',location:source.venue,url:link,image,description:'Published dates: '+stamp},today));
 }return out.filter(Boolean);
}
function galleryRows(source,html,today){
 const out=[];
 for(const m of html.matchAll(/<a\b([^>]*href=["'][^"']*\/shows-training\/[^"']+["'][^>]*)>((?:(?!<\/a>)[\s\S])*?)<\/a>\s*<p\b[^>]*>([\s\S]*?)<\/p>\s*<p\b[^>]*>([\s\S]*?)<\/p>/gi)){
  const title=text(m[2]),dates=text(m[3]),venue=text(m[4]),date=rangedDate(dates),link=url(text(htmlAttr(m[1],'href')),source.url);
  if(!title||!venue||!date||!link||!new URL(link).pathname.match(/^\/shows-training\/[^/]+\/?$/))continue;
  out.push(row(source,{title,date,time:'Check link',location:venue+', Abbotsford, BC',url:link,description:'Published run dates: '+dates},today));
 }return out.filter(Boolean);
}
function galleryPerformances(source,html,base,today){
 const h=html.match(/<section\b[^>]*>\s*<h1\b[^>]*>([\s\S]*?)<\/h1>\s*<p\b[^>]*>([\s\S]*?)<\/p>\s*<p\b[^>]*>([\s\S]*?)<\/p>/i);
 if(!h)return [];const title=text(h[1]),dates=text(h[2]),venue=text(h[3]);
 try{const next=JSON.parse(html.match(/<script\b[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1]||'{}'),data=next.props?.pageProps?.performanceData?.show?.performances;if(Array.isArray(data)&&data.length)return data.map(p=>{if(p.cancelled||!p.start)return null;const dt=isoDate(p.start);return dt?row(source,{title,...dt,location:venue+', Abbotsford, BC',url:base},today):null}).filter(Boolean)}catch{}
 const year=dates.match(/\b20\d{2}\b/)?.[0];if(!year||!venue)return [];
 return [...html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi)].map(m=>{const t=text(m[1]),d=t.match(/\b([A-Za-z]+)\s+(\d{1,2})\s+\d{1,2}(?::\d{2})?\s*(?:AM|PM)\b/i);if(!d)return null;const date=humanDate(d[1]+' '+d[2]+', '+year);return row(source,{title,date,time:timeText(t),location:venue+', Abbotsford, BC',url:base},today)}).filter(Boolean);
}
function claireRows(source,html,today){
 const out=[];
 for(const m of html.matchAll(/<div\b[^>]*class=["']show_item["'][^>]*>([\s\S]*?)(?=<div\b[^>]*class=["']show_item["']|$)/gi)){
  const body=m[1],title=tagByClass(body,'show_item_title'),image=body.match(/background-image\s*:\s*url\(['"]?([^'")]+)/i)?.[1]||'';
  if(!title)continue;
  for(const slot of body.matchAll(/<div\b([^>]*class=["']showtimes_item["'][^>]*)>([\s\S]*?)(?=<div\b[^>]*class=["']showtimes_item["']|$)/gi)){
   if(htmlAttr(slot[1],'data-past-date')==='1'||htmlAttr(slot[1],'data-on-off')==='1')continue;
   const t=tagByClass(slot[2],'desktop_copy'),date=humanDate(t),time=timeText(t);
   if(date&&time!=='Check link')out.push(row(source,{title,date,time,location:source.venue,url:source.ticketUrl,image},today));
  }
 }return out.filter(Boolean);
}
function claireSeason(source,html,today){
 const season=text(html.match(/<h[1-6]\b[^>]*>(?:(?!<\/h[1-6]>)[\s\S])*?On Stage in Season\s+20\d{2}\s*[-–]\s*20\d{2}(?:(?!<\/h[1-6]>)[\s\S])*?<\/h[1-6]>/i)?.[0]);
 const years=season.match(/(20\d{2})\s*[-–]\s*(20\d{2})/);if(!years)return [];
 const out=[];
 for(const m of html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>([\s\S]*?)(?=<h2\b|<\/section>|$)/gi)){
  const stamp=text(m[1]),d=stamp.match(/^([A-Za-z]+)\s+(\d{1,2})\s*[-–—]\s*(?:[A-Za-z]+\s+)?\d{1,2}$/);if(!d)continue;
  const month=months.indexOf(d[1].slice(0,3).toLowerCase())+1;if(!month)continue;
  const title=text([...m[2].matchAll(/<em\b[^>]*>([\s\S]*?)<\/em>/gi)].at(-1)?.[1]).replace(/\bJr\.$/i,'Junior');if(!title)continue;
  const date=validDate(month>=8?years[1]:years[2],month,+d[2]);
  out.push(row(source,{title,date,time:'Check link',location:source.venue,url:source.ticketUrl,description:'Published season run: '+stamp+'. Confirm individual performance times on ticket page.'},today));
 }return out.filter(Boolean);
}
function chilliwackRows(source,html,today){
 const out=[];
 for(const m of html.matchAll(/<h2\b[^>]*>\s*<a\b([^>]*href=["'][^"']*\/events\/[^"']+["'][^>]*)>([\s\S]*?)<\/a>\s*<\/h2>\s*<p\b[^>]*>([\s\S]*?)<\/p>\s*<p\b[^>]*>([\s\S]*?)<\/p>/gi)){
  const title=text(m[2]),venue=text(m[3]),dates=text(m[4]),date=humanDate(dates);if(!date)continue;out.push(row(source,{title,date,time:'Check link',location:[venue,source.venue].filter(Boolean).join(', '),url:url(text(htmlAttr(m[1],'href')),source.url),description:'Published dates: '+dates},today));
 }return out.filter(Boolean);
}
export function chilliwackPublicRows(source,events,instances,today){
 const catalog=new Map(events.filter(e=>e.attribute_WebsiteLocation==='Whats On'&&e.name&&e.id).map(e=>[e.id,e]));
 return instances.map(i=>{
  const e=catalog.get(i.event?.id);if(!e||i.cancelled||(!i.isOnSale&&!i.startSellingAtWeb&&!e.attribute_IsExternalEventOrFreeEvent))return null;
  const dt=isoDate(i.start);if(!dt)return null;
  return row(source,{title:e.name,...dt,location:[i.attribute_TheatreSpaces,source.venue].filter(Boolean).join(', '),url:url(e.webUrl||e.attribute_ExternalTicketURL||source.url,source.url),image:e.imageUrl,description:e.attribute_MarketingHook||e.description},today);
 }).filter(Boolean);
}
function icalRows(source,raw,today){if(!/^BEGIN:VCALENDAR/m.test(raw))throw Error('Not a calendar');const parsed=raw.replace(/\r?\n[ \t]/g,'');const out=[];for(const m of parsed.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)){const values={};for(const ln of m[1].split(/\r?\n/)){const p=ln.indexOf(':');if(p<0)continue;const key=ln.slice(0,p).split(';')[0];values[key]=ln.slice(p+1).replace(/\\[nN]/g,' ').replace(/\\([,;\\])/g,'$1');}if(/CANCELLED/i.test(values.STATUS||''))continue;const dt=values.DTSTART?.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);if(!dt)continue;const stamp=dt[1]+'-'+dt[2]+'-'+dt[3]+(dt[4]?'T'+dt[4]+':'+dt[5]+':'+dt[6]+(dt[7]||''):'');const d=isoDate(stamp);if(!d)continue;out.push(row(source,{title:values.SUMMARY,...d,location:values.LOCATION,url:url(values.URL||source.url,source.url),description:values.DESCRIPTION},today));}return out.filter(Boolean);}
/* v10.5: only publisher-dated events and public showtimes; never extrapolate recurrence. */
function rangedDate(value) {
 const t=text(value).replace(/(\d)(st|nd|rd|th)\b/gi,'$1');
 const start=t.match(/\b([A-Za-z]+)\s+(\d{1,2})\s*[-–—]\s*(?:[A-Za-z]+\s+)?\d{1,2},?\s+(20\d{2})\b/);
 return start?humanDate(start[1]+' '+start[2]+', '+start[3]):humanDate(t);
}
function sqspRows(s,html,today){
 const out=[];
 for(const m of html.matchAll(/<article\b[^>]*class=["'][^"']*\beventlist-event--upcoming\b[^"']*["'][^>]*>([\s\S]*?)<\/article>/gi)){
  const body=m[1], a=body.match(/<a\b([^>]*class=["'][^"']*\beventlist-title-link\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/i);
  if(!a)continue; const title=text(a[2]);if(s.filter&&!new RegExp(s.filter,'i').test(title))continue;
  const times=[...body.matchAll(/<time\b([^>]*?)>([\s\S]*?)<\/time>/gi)];
  const dt=times.find(x=>/\bevent-date\b/.test(htmlAttr(x[1],'class'))), tm=times.find(x=>/event-time-localized(?:-start)?\b/.test(htmlAttr(x[1],'class')));
  const date=htmlAttr(dt?.[1]||'','datetime').slice(0,10); if(!isoDate(date))continue;
  const t=timeText(text(tm?.[2]||''));const img=body.match(/<img\b([^>]*?)>/i)?.[1]||'';
  const image=htmlAttr(img,'data-src')||htmlAttr(img,'src'); const description=s.rangeOnly?'Tournament opening; see publisher for venue, full schedule and spectator access.':'Published event at '+s.name+'.';
  // Museum also hosts events elsewhere. Require the publisher's physical map address.
  if(s.physicalVenue){
   const mapLink=[...body.matchAll(/<a\b([^>]+)>/gi)].find(a=>/eventlist-meta-address-maplink/.test(htmlAttr(a[1],'class')));
   let address='';try{address=new URL(text(htmlAttr(mapLink?.[1]||'','href')),s.url).searchParams.get('q')||''}catch{}
   if(!/\bLa Conner\b/i.test(address)||!/(?:121.*(?:1st|first)|Museum of Northwest Art)/i.test(address))continue;
  }
  const eventUrl=url(text(htmlAttr(a[1],'href')),s.url);
  out.push(row(s,{title,date,time:s.rangeOnly?'Check link':t,location:s.venue,url:eventUrl,image:s.rangeOnly||/firehouse_icon|logo/i.test(image)?'':image,description},today));
 }return out.filter(Boolean);
}
function gbrcRows(s,html,today){
 const out=[];
 for(const m of html.matchAll(/<div\b[^>]*class=["'][^"']*\bgbrc-event\b[^"']*["'][^>]*>([\s\S]*?)(?=<div\b[^>]*class=["'][^"']*\bgbrc-event\b|$)/gi)){
  const b=m[1], l1=b.match(/<div\b[^>]*class=["'][^"']*\bevent-line1\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i), l2=tagByClass(b,'event-line2');
  const a=l1?.[1].match(/<a\b([^>]*?)>([\s\S]*?)<\/a>/i), d=l2.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\s+at\s+(.+)/i);
  if(!a||!d||!/^Race\b/i.test(l2))continue;
  const loc=l2.split('·')[1]?.trim();if(!loc||/\d{1,2}\/\d{1,2}\//.test(loc))continue;
  const explicit=loc.match(/(?:^|[ ,])([A-Za-z -]+),\s*WA\b/i)?.[1]||'';const town=[...s.cities].sort((a,b)=>b.length-a.length).find(c=>norm(explicit).endsWith(norm(c)))||cityIn(loc,s.cities);if(!town)continue;
  const title=text(a[2]).replace(/^GBRC\s+/i,'').replace(/\s+is now a fundraiser for.*$/i,'');
  out.push(row(s,{title,date:validDate(d[3],+d[1],+d[2]),time:timeText(d[4]),town,location:loc,url:url(text(htmlAttr(a[1],'href')),s.url),description:'Local running club race. See publisher for registration and charity details.'},today));
 }return out.filter(Boolean);
}
function schoolTicketRows(s,html,base,today){
 const x=schemaNodes(html).find(v=>v.name&&v.location?.name);if(!x||/cancel|postpon|reschedul/i.test(x.eventStatus||''))return [];
 const l=x.location,a=l.address||{}, town=cityIn(a.addressLocality,s.cities);if(!town||!/(?:secondary school|high school|secondary\b)/i.test(l.name)||/middle school|elementary|junior high/i.test(l.name)||!/^BC$|British Columbia/i.test(a.addressRegion||''))return [];
 const title=text(x.name), location=[l.name,a.streetAddress,a.addressLocality,a.addressRegion].filter(Boolean).join(', ');
 const img=Array.isArray(x.image)?x.image[0]:x.image;
 const out=[]; for(const m of text(html).matchAll(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+([A-Za-z]+\s+\d{1,2},\s+20\d{2})\s+at\s+(\d{1,2}:\d{2}\s*[AP]M)\b/gi)){
  const date=humanDate(m[1]),time=timeText(m[2]);out.push(row(s,{title,date,time,town,location,url:base,image:typeof img==='string'?img:'',description:'Secondary school performance. See ticket page for seating and price.'},today));
 }return [...new Map(out.filter(Boolean).map(r=>[r.external_id,r])).values()];
}
function lchsRows(s,html,base,today){
 if(!/\bevent-cat-lynden-christian-high-school\b/.test(html)||!/\bevent-cat-performances\b/.test(html))return [];
 const title=tagByClass(html,'post-title'),date=humanDate(tagByClass(html,'calendar-date')),time=timeText(tagByClass(html,'calendar-time'));
 if(!title||!date||/\b(?:middle school|MS|[1-8](?:st|nd|rd|th) grade|5-12)\b/i.test(title))return [];
 return [row(s,{title,date,time,location:s.venue,url:base,description:'High school performance; see school calendar for details.'},today)].filter(Boolean);
}
function lincolnRows(s,html,today){
 const out=[];
 for(const m of html.matchAll(/<td\b([^>]*\bdata-date=["'](20\d{2}-\d{2}-\d{2})["'][^>]*)>([\s\S]*?)<\/td>/gi)){
  const date=m[2];if(!isoDate(date))continue;
  for(const d of m[3].matchAll(/<div\b[^>]*class=["'][^"']*\bviews-field-title\b[^"']*["'][^>]*>[\s\S]*?<a\b([^>]*?)>([\s\S]*?)<\/a>[\s\S]*?<span\b[^>]*class=["'][^"']*\bdate-display-single\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi)){
   const title=text(d[2]);if(!/theatre|theater|concert|comedy|dance|opera|met live|stage|live in/i.test(title)||/^film:/i.test(title))continue;
   out.push(row(s,{title,date,time:timeText(text(d[3])),location:s.venue,url:url(text(htmlAttr(d[1],'href')),s.url),description:'Published Lincoln Theatre performance or screening.'},today));
  }
 }return out.filter(Boolean);
}
function actRows(s,html,today){
 const out=[];for(const m of html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>([\s\S]*?)(?=<h1\b|$)/gi)){
  const range=text(m[1]),date=rangedDate(range),t=m[2].match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i);
  if(!date||!t)continue;const title=text(t[1]).split(/\s+by\s+|\s+-\s+Book by/i)[0].trim();if(!title)continue;
  out.push(row(s,{title,date,time:'Check link',location:s.venue,url:s.url,description:'Production run: '+range+'. Opening date only; check tickets for individual showtimes.'},today));
 }return out.filter(Boolean);
}
function hockeyRangeRows(s,html,today){
 const out=[];for(const m of html.matchAll(/<li\b[^>]*>\s*<strong\b[^>]*>([^<]+)<\/strong>\s*<ul\b[^>]*>\s*<li\b[^>]*>([\s\S]*?)<\/li>/gi)){
  const title=text(m[1]),range=text(m[2]);if(!/^Date:/i.test(range))continue;const date=rangedDate(range);if(!date)continue;
  out.push(row(s,{title,date,time:'Check link',location:s.venue,url:s.url,description:range+'. Tournament opening; confirm game schedule, venue and spectator access with organizer.'},today));
 }return out.filter(Boolean);
}

// Concrete Theatre publishes separate dated showtimes in a WordPress movie listing.
// Parse only lines with an explicit weekday and date; never synthesize days from a range.
export function concreteMovieRows(s,html,today){
 const out=[],heads=[...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)];
 const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 for(let i=0;i<heads.length;i++){
  const title=text(heads[i][1]),section=html.slice(heads[i].index+heads[i][0].length,heads[i+1]?.index??html.length);
  const show=section.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i);
  if(!show||!/showtimes/i.test(text(show[1])))continue;
  let year=+(text(show[1]).match(/\b(20\d{2})\b/)||[])[1]||0;
  const imageTag=[...html.matchAll(/<img\b([^>]*?)>/gi)].find(m=>norm(htmlAttr(m[1],'alt')).startsWith(norm(title)+' '));
  const image=htmlAttr(imageTag?.[1]||'','data-src')||htmlAttr(imageTag?.[1]||'','src');
  for(const raw of section.slice(show.index+show[0].length).split(/<br\s*\/?\s*>|<\/?(?:p|li|ul|h3)\b[^>]*>/gi)){
   const line=text(raw);
   const period=line.match(/^(?:Held over:\s*)?(?:[A-Za-z]+\s+\d{1,2}\s*[-–—]\s*\d{1,2},?\s+)(20\d{2})$/i);
   if(period){year=+period[1];continue;}
   const dateLine=line.match(/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),\s+([A-Za-z]+)\s+(\d{1,2})(?:,\s*(20\d{2}))?\s+at\s+(.+)$/i);
   if(!dateLine||!(year||dateLine[4]))continue;
   const date=validDate(dateLine[4]||year,months.indexOf(dateLine[2].slice(0,3).toLowerCase())+1,+dateLine[3]);
   if(!date||days[new Date(date+'T00:00:00Z').getUTCDay()].toLowerCase()!==dateLine[1].toLowerCase())continue;
   for(const match of dateLine[5].matchAll(/\b(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\.?(?!\w)/gi)){
    if(+match[1]<1||+match[1]>12)continue;
    const time=(+match[1])+':'+(match[2]||'00')+' '+match[3].toUpperCase()+'M';
    out.push(row(s,{title,date,time,location:s.venue,url:s.url,image,description:'Published movie showtime; check theatre for admission.'},today));
   }
  }
 }
 return out.filter(Boolean);
}

export function parseExpanded(source,html,today=pacific(),base=source.url){switch(source.type){case 'concrete':return concreteMovieRows(source,html,today);case 'sqsp':return sqspRows(source,html,today);case 'gbrc':return gbrcRows(source,html,today);case 'school_ticket':return schoolTicketRows(source,html,base,today);case 'lchs_performances':return lchsRows(source,html,base,today);case 'lincoln_calendar':return lincolnRows(source,html,today);case 'act_runs':return actRows(source,html,today);case 'hockey_ranges':return hockeyRangeRows(source,html,today);case 'schema':case 'details':return schemaRows(source,html,base,today);case 'race_list':return raceRows(source,html,today);case 'bc_races':return bcRaceRows(source,html,today);case 'sports_table':return tableRows(source,html,today);case 'wwu_theatre':return campusRows(source,html,today);case 'comedy_cards':return comedyRows(source,html,today);case 'gallery':return galleryRows(source,html,today);case 'chilliwack':return chilliwackRows(source,html,today);case 'mbt':return mbtDetails(source,html,base,today);case 'claire':return claireRows(source,html,today);case 'ics_export':return icalRows(source,html,today);default:return [];}}
async function get(url){const r=await fetch(url,{headers:{'User-Agent':'PNWEventsBot/2.0 (public event calendar sync)','Accept':'text/html,application/xhtml+xml,text/calendar,application/json;q=0.8'},signal:AbortSignal.timeout(16000)});if(!r.ok)throw Error('HTTP '+r.status);return (await r.text()).slice(0,6_000_000);}
async function pool(items,limit,fn,failures){const out=[];let i=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length){const j=i++;try{out[j]=await fn(items[j])}catch(e){out[j]=[];if(failures)failures.push(e);console.warn('Expanded calendar detail skipped: '+e.message)}}}));return out.flat();}
export async function fetchSource(s,today,failures=[]){let rows=[];
 if(s.type==='chilliwack'){
  try{const [e,i]=await Promise.all([get(s.api+'events'),get(s.api+'instances')]);rows=chilliwackPublicRows(s,JSON.parse(e),JSON.parse(i),today);if(rows.length)return rows;}catch(e){failures.push(e);}
 }
 if(s.type==='claire'){
  try{rows=claireRows(s,await get(s.ticketUrl),today);if(rows.length)return rows;}catch(e){failures.push(e);}
  return claireSeason(s,await get(s.url),today);
 }
 const html=await get(s.feed||s.url);
 if(s.type==='school_ticket'){const urls=links(html,s.url,s.pattern).filter(u=>/eventId=\d+$/.test(u)).slice(0,35);rows=await pool(urls,3,async u=>parseExpanded(s,await get(u),today,u),failures);}
 else if(s.type==='lchs_performances'){const urls=links(html,s.url,'/event/').filter(u=>/\/(?:hs-|all-hs-|9-12-)/.test(u)&&/musical|concert|performance|drama|play/.test(u)).slice(0,20);rows=await pool(urls,3,async u=>parseExpanded(s,await get(u),today,u),failures);}
 else if(s.type==='lincoln_calendar'){const [y,m]=today.split('-').map(Number);const urls=Array.from({length:3},(_,i)=>{const d=new Date(Date.UTC(y,m-1+i,1));return s.url+'?date='+d.toISOString().slice(0,7)});rows=await pool(urls,2,async u=>parseExpanded(s,await get(u),today,u),failures);}
 else if(s.type==='mbt'){const cards=mbtCards(s,html,today);rows=await pool(cards,3,async card=>{try{const exact=mbtDetails(s,await get(card.url),card.url,today);return exact.length?exact:[card]}catch(e){failures.push(e);return [card]}},failures);}
 else if(s.type==='gallery'){const cards=galleryRows(s,html,today);const urls=links(html,s.url,'/shows-training/').filter(u=>/\/performances\/?$/.test(new URL(u).pathname));rows=await pool(urls,3,async u=>{const fallback=cards.filter(c=>u.startsWith(c.url.replace(/\/$/,'')+'/'));try{const exact=galleryPerformances(s,await get(u),u,today);return exact.length?exact:fallback}catch(e){failures.push(e);return fallback}},failures);}
 else if(s.type==='details'){const urls=links(html,s.url,s.pattern).slice(0,24);rows=await pool(urls,3,async u=>parseExpanded(s,await get(u),today,u),failures);}
 else {rows=parseExpanded(s,html,today);if(s.pagination){const extra=links(html,s.url,'/events/list/page/').filter(u=>/\/page\/[23]\//.test(u)).slice(0,2);rows.push(...await pool(extra,2,async u=>parseExpanded(s,await get(u),today,u),failures));}}
 console.log('Expanded '+s.name+' ['+s.id+']: '+rows.length+' candidates');return rows;}
export async function fetchExpandedEvents(){const today=pacific();const rows=await pool(EXPANDED_SOURCES,4,async s=>{try{const failures=[];const r=await fetchSource(s,today,failures);reportSource('Expanded events',s,r,failures);return r}catch(e){reportSource('Expanded events',s,[],[e]);console.warn('Expanded '+s.name+' skipped: '+e.message);return [];}});return [...new Map(rows.map(r=>[r.external_id,r])).values()];}

export {mbtCards,galleryPerformances,claireSeason};
