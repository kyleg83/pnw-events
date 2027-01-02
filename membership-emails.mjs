// Free-only, opted-in trial series; no tracking pixels or personal info in logs.
const origin='https://pnwevents.app', cap=15, reserved=60;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const sequence={
 1:{subject:'Your next family adventure starts here',heading:'Make this week a little more memorable',body:'Welcome to PNW Events & Activities! Your seven-day full-access trial is here. Pick your favorite towns, set your interests, and browse what’s happening today or this weekend. Save a few ideas and spend less time searching for things everyone will enjoy.',cta:'Discover local events'},
 2:{subject:'Three ways to make weekend planning easier',heading:'Make PNW Events work for your family',body:'1. Try the map to discover activities near home. 2. Save your favorite events and find them again when you need them. 3. Select family-friendly, free or nearby activities to narrow your plans. Your trial gives you full access to regional discovery, theater, sports, parks and more.',cta:'Plan your next outing'},
 3:{subject:'Keep discovering after your free trial',heading:'More adventures, less searching',body:'Your full-access trial is nearly over. Stay on Free with limited event discovery, or choose full membership for $5.95 per month or $60 per year (USD). Annual membership saves $11.40 compared with 12 monthly payments. No automatic charge at the end of the trial, and your saved events and preferences stay with you.',cta:'Explore membership options'},
 4:{subject:'Welcome to PNW Events membership!',heading:'You’re ready for more adventures',body:'Thanks for becoming a member. Explore the full event and experience catalog, map discovery and personalized recommendations. Your saved events and preferences are still here. Manage your subscription from your account whenever you need to.',cta:'Explore your membership'}
};
export function render(r){
 const m=sequence[r.step];if(!m||!r.postal_address||!r.unsubscribe_token)throw Error('Incomplete email configuration');
 const name=(r.first_name||'').trim().slice(0,60),greeting=name?'Hi '+name+',':'Hello,';
 const url=r.step===3?origin+'/#membership-plans':origin+'/',unsub=origin+'/#marketing-unsubscribe='+encodeURIComponent(r.unsubscribe_token);
 const footer='PNW Events & Activities · '+r.postal_address+' · support@pnwevents.app. You opted in to optional membership tips and offers.';
 return {subject:m.subject,textContent:[m.heading,greeting,m.body,m.cta+': '+url,footer,'Unsubscribe: '+unsub].join('\n\n'),htmlContent:'<main style="max-width:600px;margin:auto;font-family:Arial,sans-serif;color:#12304b;line-height:1.7"><h1 style="font-size:23px;color:#12304b">PNW Events &amp; Activities</h1><h2>'+esc(m.heading)+'</h2><p>'+esc(greeting)+'</p><p>'+esc(m.body)+'</p><p><a style="display:inline-block;background:#1d4ed8;color:white;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold" href="'+esc(url)+'">'+esc(m.cta)+'</a></p><hr><p style="font-size:12px;color:#475569">'+esc(footer)+' <a href="'+esc(unsub)+'">Unsubscribe</a></p></main>',headers:{'List-Unsubscribe':'<'+unsub+'>'}};
}
async function run(){
 if(process.env.PNW_MEMBERSHIP_EMAIL_ENABLED!=='true'){console.log('Membership email disabled.');return;}
 const base=process.env.SUPABASE_URL?.replace(/\/$/,''),key=process.env.SUPABASE_SECRET_KEY,bkey=process.env.BREVO_API_KEY;
 if(!base||!key||!bkey)throw Error('Configuration missing');
 const sb=async(path,method='POST',body)=>{let res=await fetch(base+'/rest/v1/'+path,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(body),signal:AbortSignal.timeout(18000)});if(!res.ok)throw Error('Database '+res.status);return res.status===204?null:res.json()};
 const brevo=(path,body)=>fetch('https://api.brevo.com/v3/'+path,{method:body?'POST':'GET',headers:{'api-key':bkey,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)});
 const check=await brevo('account');if(!check.ok)return console.log('Free quota unverified; no emails sent.');
 const account=await check.json(),plans=Array.isArray(account.plan)?account.plan:[],free=plans.find(p=>String(p.type).toLowerCase()==='free'&&Number(p.credits)>reserved);
 if(!free||plans.some(p=>/pay.as.you.go|subscription|enterprise|premium|starter|business/i.test(String(p.type))))return console.log('Free quota unverified; no emails sent.');
 const rows=await sb('rpc/pnw_marketing_recipients','POST',{p_limit:Math.min(cap,Math.floor(Number(free.credits)-reserved))});
 let sent=0,failed=0;
 for(const r of rows||[]){
  const msg=render(r);if(!await sb('rpc/pnw_claim_marketing','POST',{p_user:r.user_id,p_step:r.step}))continue;
  let status='failed',stop=false;
  try{let res=await brevo('smtp/email',{sender:{name:'PNW Events & Activities',email:'support@pnwevents.app'},replyTo:{email:'support@pnwevents.app'},to:[{email:r.email}],...msg,tags:['pnw-membership-'+r.step]});if(res.ok){status='sent';sent++;}else failed++;stop=[402,429].includes(res.status);}catch{failed++;} // Never retry ambiguous delivery.
  await sb('pnw_marketing_deliveries?user_id=eq.'+encodeURIComponent(r.user_id)+'&step=eq.'+r.step,'PATCH',{status});if(stop)break;
 }
 console.log('Membership email totals: sent '+sent+', failed '+failed+'.');
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)await run();
