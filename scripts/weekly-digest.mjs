import {eventNonActivity,eventExpired,eventLocalNow,eventOfficialUrl,eventDescription} from '../event-policy.mjs';
import {pnwAddDays,pnwFamilyFriendly} from '../discovery-tools.mjs';
const ORIGIN='https://pnwevents.app', CAP=20, RESERVED=60;
const sourceKey=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=x=>String(x??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const parent={'Theater & Performing Arts':'Music & Arts','School & College Performances':'Schools & Colleges','Races & Running':'Sports','Cycling & Mountain Biking':'Sports','Community Sports':'Sports','Comedy & Improv':'Music & Arts'};
function audienceMatch(r,a){
 if(!Array.isArray(a)||!a.length)return true;
 if(r.who==='All Ages')return true;
 return a.includes(r.who)||a.includes('Family')&&pnwFamilyFriendly(r)||['Young Adults','Couples','Older Folks'].some(x=>a.includes(x))&&r.who==='Adults';
}
export function digestEvents(rows,preference,now=new Date()){
 const p=preference||{},towns=p.enabled_towns||{},cats=p.category_sliders||{},feeds=Array.isArray(p.enabled_feeds)?p.enabled_feeds:[],aud=p.profile_settings?.audiences||[];
 const local={US:eventLocalNow('US',now),BC:eventLocalNow('BC',now)};
 const selected=rows.filter(r=>{
  const region=['BC','CA'].includes(r.region)?'BC':'US',today=local[region].slice(0,10);
  if(!r.id||!r.title||!r.town||!r.event_date||r.event_date<today||r.event_date>pnwAddDays(today,6)||eventExpired(r,now,local[region])||eventNonActivity(r)||r.school_notice||r.quality_reason)return false;
  if(Object.keys(towns).length&&towns[r.town]!==true)return false;
  if(cats[r.category]===0||cats[parent[r.category]]===0||Number(r.match_score||0)<Number(p.min_match||0)||!audienceMatch(r,aud))return false;
  const matches=feeds.filter(f=>[f.name,...(Array.isArray(f.sourceNames)?f.sourceNames:[])].some(n=>sourceKey(n)===sourceKey(r.source)));
  const provider=matches.find(f=>f.town===r.town)||matches.find(f=>f.group===r.source_group)||matches[0];
  if(provider?.enabled===false)return false;
  if(!provider&&['Libraries','High Schools','Local Colleges','Schools & Colleges'].includes(r.source_group)&&!feeds.some(f=>f.enabled!==false&&(f.group===r.source_group||r.source_group==='Schools & Colleges'&&['High Schools','Local Colleges'].includes(f.group))))return false;
  return true;
 });
 const seen=new Set(),chosen=[],perCategory=new Map();
 selected.sort((a,b)=>(Number(cats[b.category]??100)-Number(cats[a.category]??100))||a.event_date.localeCompare(b.event_date)||String(a.time).localeCompare(String(b.time))||String(a.id).localeCompare(String(b.id)));
 for(const r of selected){
  const key=r.browse_key&&!r.browse_key.startsWith('row:')?r.browse_key+'|'+r.event_date:[sourceKey(r.title),r.town,r.event_date,r.time,sourceKey(r.venue_location)].join('|');
  if(seen.has(key)||((perCategory.get(r.category)||0)>=3))continue;
  seen.add(key);chosen.push(r);perCategory.set(r.category,(perCategory.get(r.category)||0)+1);if(chosen.length>=8)break;
 }
 return chosen;
}
const timeLabel=r=>String(r.time||'Check publisher').replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?!\s*[ap]m)/gi,(_,h,m)=>(Number(h)%12||12)+(m==='00'?'':':'+m)+(Number(h)>=12?' p.m.':' a.m.'))+' ('+(['BC','CA'].includes(r.region)?'BC':'WA')+' local)';
const dateLabel=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
function render(events,token){
 const unsubscribe=ORIGIN+'/#digest-unsubscribe='+encodeURIComponent(token);
 const links=events.map(r=>({r,url:eventOfficialUrl(r)||ORIGIN+'/events/'}));
 const text=['Your week in the PNW','Upcoming activities matching your selected towns and interests. Confirm all details with the organizer.',...links.map(({r,url})=>clean(r.title)+' — '+r.town+' · '+dateLabel(r.event_date)+' · '+timeLabel(r)+'\n'+url),'Explore more: '+ORIGIN,'Unsubscribe: '+unsubscribe,'Questions? support@pnwevents.app'].join('\n\n');
 const html='<div style="font-family:Arial,sans-serif;max-width:580px;margin:auto;color:#172c40"><h1 style="color:#123e67">Your week in the PNW</h1><p>Upcoming activities matching your selected towns and interests. Confirm details with the organizer.</p>'+links.map(({r,url})=>'<div style="border-top:1px solid #e2e8f0;padding:14px 0"><strong>'+escape(clean(r.title))+'</strong><p style="margin:6px 0;font-size:14px">'+escape(r.town)+' · '+escape(dateLabel(r.event_date))+' · '+escape(timeLabel(r))+'</p><a style="color:#1468a7" href="'+escape(url)+'">'+(url.includes('/events/')&&url.startsWith(ORIGIN)?'Browse event information':'See publisher details')+'</a></div>').join('')+'<p><a href="'+ORIGIN+'">Explore more events</a></p><p style="font-size:12px;color:#64748b">You opted into this weekly email. <a href="'+escape(unsubscribe)+'">Unsubscribe</a> anytime. Questions? <a href="mailto:support@pnwevents.app">support@pnwevents.app</a></p></div>';
 return {text,html,unsubscribe};
}
async function run(){
 if(process.env.PNW_DIGEST_ENABLED!=='true'||!process.env.BREVO_API_KEY){console.log('Digest sending disabled; opt-in data is unaffected.');return;}
 const api=process.env.SUPABASE_URL?.replace(/\/$/,''),key=process.env.SUPABASE_SECRET_KEY,bkey=process.env.BREVO_API_KEY;
 if(!api||!key)throw Error('Supabase configuration missing');
 const sb=async(path,opts={})=>{const res=await fetch(api+'/rest/v1/'+path,{...opts,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',...(opts.headers||{})},signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('Supabase response '+res.status);return res.status===204?null:res.json()};
 const rpc=(name,args)=>sb('rpc/'+name,{method:'POST',body:JSON.stringify(args)});
 const brevo=async(path,opts={})=>fetch('https://api.brevo.com/v3/'+path,{...opts,headers:{'api-key':bkey,'Content-Type':'application/json'},signal:AbortSignal.timeout(20000)});
 // Fail closed unless provider confirms an explicitly free credit plan with remaining capacity.
 const check=await brevo('account');if(!check.ok){console.log('Unable to verify free Brevo quota; no messages sent.');return;}
 const account=await check.json(),plans=Array.isArray(account.plan)?account.plan:[];
 const free=plans.find(p=>String(p.type).toLowerCase()==='free'&&Number.isFinite(Number(p.credits))&&Number(p.credits)>RESERVED);
 if(!free||plans.some(p=>/pay.as.you.go|subscription|enterprise|premium|starter|business/i.test(String(p.type)))){console.log('Free-only quota could not be verified; no messages sent.');return;}
 const limit=Math.min(CAP,Math.floor(Number(free.credits)-RESERVED));if(limit<1)return;
 const now=new Date(),today=eventLocalNow('US',now).slice(0,10),dow=new Date(today+'T12:00:00Z').getUTCDay(),week=pnwAddDays(today,-((dow+6)%7));
 const recipients=await rpc('pnw_digest_recipients',{p_week:week,p_limit:limit});
 if(!Array.isArray(recipients)||!recipients.length){console.log('No eligible opted-in recipients.');return;}
 const rows=[];
 for(let offset=0;offset<10000;offset+=500){
  const q=new URLSearchParams({select:'id,title,town,region,event_date,time,category,who,price,match_score,source,source_group,url,description,venue_location,browse_key,school_notice,quality_reason',event_date:'gte.'+today,order:'event_date.asc,id.asc',limit:'500',offset:String(offset)});q.append('event_date','lte.'+pnwAddDays(today,7));
  const page=await sb('pnw_event_catalog?'+q);if(!Array.isArray(page))throw Error('Invalid public catalog');rows.push(...page);if(page.length<500)break;if(offset===9500)throw Error('Catalog unexpectedly large; not sending a partial digest');
 }
 let sent=0,failed=0,skipped=0;
 for(const recipient of recipients.slice(0,limit)){
  const events=digestEvents(rows,recipient.preferences,now);if(!events.length){skipped++;continue;}
  if(!await rpc('pnw_claim_digest',{p_user:recipient.user_id,p_week:week})){skipped++;continue;}
  const msg=render(events,recipient.unsubscribe_token);let status='failed';
  try{
   const res=await brevo('smtp/email',{method:'POST',body:JSON.stringify({sender:{name:'PNW Events & Activities',email:'support@pnwevents.app'},to:[{email:recipient.email}],subject:'Your week in the PNW',htmlContent:msg.html,textContent:msg.text,replyTo:{email:'support@pnwevents.app'},tags:['pnw-weekly-digest']})});
   if(res.ok){sent++;status='sent';}else failed++;
   if(res.status===402||res.status===429){await sb('pnw_digest_deliveries?user_id=eq.'+recipient.user_id+'&week_start=eq.'+week,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status})});break;}
  }catch{failed++;} // Never retry an ambiguous send; unique claim prevents duplicate delivery.
  await sb('pnw_digest_deliveries?user_id=eq.'+recipient.user_id+'&week_start=eq.'+week,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status})});
 }
 console.log('Weekly digest totals — sent: '+sent+'; failed: '+failed+'; skipped: '+skipped+'. No recipient information logged.');
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)await run();
