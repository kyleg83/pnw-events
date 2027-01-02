// Shared event quality, timing, link and activity policy. No account or DB writes.
function eventActivity(e){
 const title=String(e.title||''),desc=String(e.desc||e.description||''),category=String(e.category||'');
 const rules=ACTIVITY_RULES;
 const exact=rules.filter(x=>!['family','school','sport','outdoor'].includes(x[0]));
 if(/\b(trivia|pub quiz|quiz night|music bingo|bingo)\b/i.test(title))return 'trivia';
 return exact.find(x=>x[1].test(title))?.[0] || exact.find(x=>x[1].test(category))?.[0] || exact.find(x=>x[1].test(desc.slice(0,240)))?.[0] || rules.find(x=>x[1].test(title))?.[0] || rules.find(x=>x[1].test(category))?.[0] || 'community';
}
const ACTIVITY_RULES=[
 ['swimming',/\b(swim(?:s|ming|mer|mers)?|aquatics?|polar (?:bear )?(?:plunge|dip|swim)|pool swim|water polo)\b/i],
 ['basketball',/\b(basketball|hoops)\b/i],
 ['football',/\b(football|gridiron|flag football)\b/i],
 ['soccer',/\b(soccer|futsal)\b/i],
 ['baseball',/\b(baseball|softball|little league)\b/i],
 ['hockey',/\b(hockey|ice hockey)\b/i],
 ['volleyball',/\b(volleyball|beach volleyball)\b/i],
 ['wrestling',/\b(wrestling|wrestler|grappling)\b/i],
 ['running',/\b(run(?:ning|ners?|s)?|walk.run|5k|10k|half marathon|marathon|track and field|cross.country|fun run)\b/i],
 ['cycling',/\b(cycl(?:e|es|ing|ist|ists)|bik(?:e|es|ing)|mtb|bmx|mountain biking)\b/i],
 ['hiking',/\b(hik(?:e|es|ing|ers?)|trail walk|nature walk|walking tour|guided walk|trekking)\b/i],
 ['pickleball',/\b(pickleball)\b/i],['tennis',/\b(tennis|badminton|racquetball|squash)\b/i],
 ['skating',/\b(skating|skateboard(?:ing)?|ice skat(?:e|ing)|roller skating)\b/i],
 ['snow',/\b(ski(?:ing|ers?)?|snowboard(?:ing)?|snowshoe(?:ing)?)\b/i],
 ['paddle',/\b(kayak(?:ing)?|canoe(?:ing)?|paddleboard(?:ing)?|rowing|paddling)\b/i],
 ['fishing',/\b(fish(?:ing|er(?:man|men))|angling)\b/i],
 ['golf',/\b(golf(?:ing)?|disc golf)\b/i],
 ['gymnastics',/\b(gymnastics|gymnast|cheerleading|cheer team)\b/i],
 ['martial',/\b(karate|judo|taekwondo|martial arts|boxing)\b/i],
 ['trivia',/\b(trivia|pub quiz|quiz night|music bingo|bingo)\b/i],
 ['knit',/\b(knit(?:ting|ters?)?|crochet|needlework|quilting|sewing|yarn)\b/i],
 ['meditate',/\b(meditation|meditat(?:e|ing)|mindfulness|breathwork|tai chi|yoga)\b/i],
 ['tech',/\b(tech help|technology|digital help|computer|coding|robotics|device help|software|laptop)\b/i],
 ['read',/\b(story\s?time|book club|reading|novel|author|poetry|literacy|library books)\b/i],
 ['market',/\b(farmers?[’']? market|craft fair|artisan market|holiday market|farm market|flea market|marketplace)\b/i],
 ['brewery',/\b(brewery|brewing|taproom|beer tasting|wine tasting|wine bar|cidery)\b/i],
 ['theater',/\b(theat(?:re|er)|musical|stage play|performing arts|improv|comedy|dramatic performance)\b/i],
 ['movie',/\b(movie|cinema|film screening|film festival)\b/i],
 ['music',/\b(music|concert|choir|jazz|symphony|acoustic|karaoke|open mic|guitar|band performance)\b/i],
 ['dance',/\b(danc(?:e|ing|ers?)|ballet|ballroom|salsa dance)\b/i],
 ['art',/\b(art|craft|painting|pottery|drawing|gallery|ceramics|maker|exhibit|workshop art)\b/i],
 ['museum',/\b(museum|history exhibition|heritage exhibit|science center)\b/i],
 ['celebrate',/\b(new year(?:s|[’']s)?|nye|countdown|gala|party|celebration|festival|fireworks|holiday lights)\b/i],
 ['games',/\b(lego|board games?|gaming|chess|puzzles?|game night)\b/i],
 ['food',/\b(food|cafe|café|restaurant|coffee|baking|cooking|food truck|dinner)\b/i],
 ['outdoor',/\b(park|forest|outdoors?|nature|garden|birding|harbor|camping|trail)\b/i],
 ['family',/\b(family|children|kids|toddler|preschool|youth|day camp)\b/i],
 ['school',/\b(school|college|university|graduation|student|education)\b/i],
 ['sport',/\b(sports?|athletics?|tournament|fitness)\b/i]
];
function eventNonActivity(e){
 const t=String(e.title||'').trim(),d=String(e.desc||e.description||'').trim();
 if(/\b(?:cancelled|canceled|cancellation|postponed)\b/i.test(t)||/^(?:status:\s*)?(?:this (?:event|program|class|game|performance) (?:has been|is) )?(?:cancelled|canceled|postponed)\b/i.test(d))return true;
 if(/\b(?:city hall|town hall|municipal (?:office|hall|building)s?|city (?:office|building|facility|facilities)s?|county (?:office|building)s?|district offices?|library|libraries|branches?|campus|school|offices?|administration|government offices?)\b.{0,50}\b(?:closed|closure|closing early|closes|not open)\b/i.test(t))return true;
 if(/^(?:closed (?:for|on|today|due to)|office closure|holiday closure|statutory holiday|no public services|administrative day|professional development day|non.instructional day|early dismissal|no school)\b/i.test(t))return true;
 return /^(?:closed|closure|cancelled|canceled|postponed|venue-placeholder|placeholder|duplicate|private)$/i.test(e.qualityReason||e.quality_reason||'');
}
function eventLocalNow(region,now=new Date()){
 const tz=['BC','CA'].includes(region)?(now.getTime()>=Date.parse('2026-03-08T10:00:00Z')?'Etc/GMT+7':'America/Vancouver'):'America/Los_Angeles';
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
}
function eventEnd(e){
 const d=String(e.date||e.event_date||''), time=String(e.time||'').trim(),desc=String(e.desc||e.description||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return '';
 const marker=desc.match(/\[PNW_END:(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})\]/);
 if(marker&&marker[1]>=d+'T00:00')return marker[1];
 const cleaned=time.replace(/\b([ap])\.m\./gi,'$1m').replace(/\s+/g,' ');
 const range=cleaned.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:[-–—]|\bto\b|\buntil\b)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i);
 const tokens=range?[range[1].trim(),range[2].trim()]:[];
 if(tokens.length<2||!tokens.some(x=>/:|am|pm/i.test(x)))return '';
 const toMin=(token,mer='')=>{const m=token.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);if(!m)return null;const mode=(m[3]||mer).toLowerCase(),h=+m[1],mm=+(m[2]||0);if(mm>59||h>23||mode&&(!h||h>12))return null;return (mode?h%12+(mode==='pm'?12:0):h)*60+mm;};
 const last=tokens.at(-1),first=tokens[0],mer=last.match(/(am|pm)$/i)?.[1]||'';
 let a=toMin(first,mer),b=toMin(last);if(a===null||b===null)return '';
 // A same-suffix range such as 11–1 pm can cross noon: retain rather than guess a wrong end date.
 if(b<a&&!/am|pm/i.test(first))a-=720;
 const date=new Date(d+'T12:00:00Z');if(b<a)date.setUTCDate(date.getUTCDate()+1);
 return date.toISOString().slice(0,10)+'T'+String(Math.floor(b/60)).padStart(2,'0')+':'+String(b%60).padStart(2,'0');
}
function eventExpired(e,now=new Date(),localOverride=''){
 if(e.frequency==='permanent')return false;
 const date=String(e.date||e.event_date||'');if(!date)return false;
 const local=localOverride||eventLocalNow(e.region,now),end=eventEnd(e);
 return end?local>=end:date<local.slice(0,10);
}
function eventDescription(e){return String(e.desc||e.description||'').replace(/\s*\[PNW_END:\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\]/g,'').trim();}
function eventLinkKind(value){
 try{
 const u=new URL(value);if(u.protocol==='webcal:')return 'calendar';if(!/^https?:$/.test(u.protocol)||u.username||u.password)return 'none';
 const path=u.pathname.toLowerCase().replace(/\/+$/,'');
 if(/\.(?:ics|ical|ifb|rss|xml)$|(?:^|\/)ical(?:endar)?(?:[._/-]|$)|calendar[-_/](?:feed|subscribe|subscription|export)|\/feed(?:\/|$)|\/rss(?:\/|$)/.test(path)||[...u.searchParams.keys()].some(k=>/^(?:ical|ics|feed|format)$/i.test(k)&&/ical|ics|calendar|rss|^1$/i.test(u.searchParams.get(k))))return 'calendar';
 if(/(^|\.)google\.[a-z.]+$|(^|\.)bing\.com$|(^|\.)duckduckgo\.com$|(^|\.)search\.yahoo\.com$/.test(u.hostname)&&(/search|\/url$/.test(path)||u.searchParams.has('q')))return 'search';
 if(/\.(?:jpe?g|png|gif|webp|pdf|zip)$/i.test(path))return 'none';
 if([...u.searchParams.keys()].some(k=>/^(?:eventid|event_id|eid|event|event_id|showid|programid|performanceid)$/i.test(k)&&u.searchParams.get(k)))return 'direct';
 if(!path||/\/(?:events?|calendar|schedule|what[’']?s-?on|whats-on|events-tickets|event-directory|upcoming|list|search|tickets|current-shows|on-stage-new|activities|programs|index\.php|calendar\.aspx)$/.test(path)||/\/(?:events?|calendar)\/(?:list|month|week|day)$/.test(path))return 'publisher';
 if(/\/search(?:\/|$)/.test(path)||u.searchParams.has('search')||u.searchParams.has('q'))return 'search';
 return 'direct';
 }catch{return 'none';}
}
function unwrapEventLink(value){
 try{const u=new URL(String(value||'').replace(/&amp;/gi,'&'));
 if(/(^|\.)google\.[a-z.]+$/.test(u.hostname)&&u.pathname==='/url'){
 const target=u.searchParams.get('url')||u.searchParams.get('q');if(target&&/^https?:\/\//i.test(target))return target;
 }
 return u.href;}catch{return '';}
}
function eventOfficialUrl(e){
 const original=unwrapEventLink(e.url);
 if(eventLinkKind(original)==='direct')return original;
 const candidates=eventDescription(e).replace(/&amp;/gi,'&').match(/https?:\/\/[^\s<>"'\])]+/gi)||[];
 for(const raw of candidates){const v=unwrapEventLink(raw.replace(/[.,;]+$/,''));if(eventLinkKind(v)!=='direct')continue;
   try{const a=new URL(v),b=original?new URL(original):null;if(/\/(?:events?|programs?|shows?|performances?|tickets?|details?)\//i.test(a.pathname)||[...a.searchParams.keys()].some(k=>/^(?:eventid|event_id|eid|showid|programid)$/i.test(k)))return v;}catch{}
 }
 return '';
}
function activityPhotoMatches(topic,metadata){
 const s=String(metadata||'');
 if(/\b(?:logo|poster|diagram|illustration|drawing|screenshot|flag|map|stamp|icon|artifact|artefact|shard|excavation|specimen)\b/i.test(s))return false;
 const aliases={swimming:/\b(swim\w*|aquatic\w*|water polo|pool|polar plunge)\b/i,basketball:/\b(basketball|hoop)\b/i,football:/\b(american football|gridiron|flag football|touch football|football helmet)\b/i,soccer:/\b(soccer|association football|futsal)\b/i,baseball:/\b(baseball|softball)\b/i,running:/\b(running|runner\w*|marathon|5k|10k|road race|cross.country)\b/i,cycling:/\b(cycl\w*|bicycl\w*|mountain bik\w*|bmx)\b/i,hiking:/\b(hik\w*|trek\w*|trail walk)\b/i,trivia:/\b(trivia|pub quiz|quiz night|quiz competition|bingo)\b/i,read:/\b(book\w*|read\w*|storytime|librar\w*)\b/i,tech:/\b(computer\w*|laptop\w*|coding|robotics|typing)\b/i,market:/\b(market|produce stall|farmers market)\b/i,brewery:/\b(brew\w*|taproom|beer|wine|cidery)\b/i,theater:/\b(theat\w*|stage play|musical|comedy|performing arts)\b/i,movie:/\b(movie|cinema|film screening)\b/i,community:/\b(community|gathering|public event|workshop|festival)\b/i,art:/\b(art|craft\w*|paint\w*|potter\w*|ceramic\w*|gallery|exhibit\w*)\b/i,meditate:/\b(meditat\w*|yoga|mindfulness|tai chi)\b/i,knit:/\b(knit\w*|crochet\w*|quilting|sewing|yarn)\b/i,celebrate:/\b(confetti|balloon\w*|firework\w*|festival|celebrat\w*|new year)\b/i};
 return !!(aliases[topic]||ACTIVITY_RULES.find(x=>x[0]===topic)?.[1])?.test(s);
}
function publisherPhotoMatches(e,topic){
 const image=String(e.image||e.image_url||'');if(!image)return false;
 try{const u=new URL(image),label=decodeURIComponent(u.pathname).replace(/[-_+.\/]/g,' ');
 if(/\b(?:logo|banner|placeholder|default|favicon|sprite|avatar|generic|social share)\b/i.test(label))return false;
 const m=e.imageVisual||e.image_visual,proof=m?.publisher;
 const normalize=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 if(m?.url===image&&!m.unavailable&&proof?.date===String(e.event_date||e.date||'')&&normalize(proof.title)===normalize(e.title)&&eventLinkKind(proof.page)==='direct'&&unwrapEventLink(proof.source)===unwrapEventLink(e.url))return true;
 if(activityPhotoMatches(topic,label))return true;
 const words=String(e.title||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').split(' ').filter(x=>x.length>=5&&!['event','their','there','school','library','community','annual','program'].includes(x));
 return words.length>=2&&words.filter(x=>label.toLowerCase().includes(x)).length>=2;
 }catch{return false;}
}
export {ACTIVITY_RULES,eventActivity,eventNonActivity,eventLocalNow,eventEnd,eventExpired,eventDescription,eventLinkKind,eventOfficialUrl,activityPhotoMatches,publisherPhotoMatches};
