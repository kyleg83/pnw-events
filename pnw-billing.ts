// Deploy as Supabase Edge Function pnw-billing with JWT gateway verification OFF:
// checkout/portal validate bearer token using Supabase Auth; webhooks validate Stripe signature.
const env=(n:string)=>Deno.env.get(n)||'';
const origin='https://pnwevents.app';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const stripeKey=()=>env('STRIPE_SECRET_KEY');
const serviceKey=()=>env('SUPABASE_SERVICE_ROLE_KEY');
const api=()=>env('SUPABASE_URL');
async function db(path:string,method='GET',body?:unknown,prefer=''){
 const r=await fetch(api()+'/rest/v1/'+path,{method,headers:{apikey:serviceKey(),Authorization:'Bearer '+serviceKey(),'Content-Type':'application/json',Prefer:prefer},body:body===undefined?undefined:JSON.stringify(body)});
 if(!r.ok)throw Error('database '+r.status);const data=await r.text();return data?JSON.parse(data):null;
}
async function stripe(path:string,fields?:Record<string,string>,idempotency?:string){
 const headers:Record<string,string>={Authorization:'Bearer '+stripeKey(),'Stripe-Version':'2024-06-20'};
 if(fields)headers['Content-Type']='application/x-www-form-urlencoded';
 if(idempotency)headers['Idempotency-Key']=idempotency;
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:fields?'POST':'GET',headers,body:fields?new URLSearchParams(fields):undefined});
 if(!r.ok)throw Error('Stripe '+r.status);return await r.json();
}
function eq(x:string){return encodeURIComponent(x);}
async function validSignature(raw:string,header:string){
 const parts=header.split(',').map(s=>s.trim().split('=')),t=parts.find(x=>x[0]==='t')?.[1],sig=parts.filter(x=>x[0]==='v1').map(x=>x[1]);
 if(!t||!/^\d+$/.test(t)||Math.abs(Date.now()/1000-Number(t))>300||!env('STRIPE_WEBHOOK_SECRET'))return false;
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(env('STRIPE_WEBHOOK_SECRET')),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(t+'.'+raw))),expected=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
 return sig.some(s=>{if(s.length!==expected.length)return false;let d=0;for(let i=0;i<s.length;i++)d|=s.charCodeAt(i)^expected.charCodeAt(i);return d===0;});
}
async function webhook(req:Request){
 const raw=await req.text();if(!await validSignature(raw,req.headers.get('stripe-signature')||''))return response({error:'Invalid signature'},400);
 const e=JSON.parse(raw);if(Boolean(e.livemode)!==/^(?:sk|rk)_live_/.test(stripeKey()))return response({error:'Mode mismatch'},400);
 const obj=e.data?.object;let id='';
 if(['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'].includes(e.type))id=obj?.id;
 else if(e.type==='checkout.session.completed')id=obj?.subscription;
  else if(['invoice.paid','invoice.payment_failed'].includes(e.type))id=obj?.subscription||obj?.parent?.subscription_details?.subscription;
 else return response({ok:true});
 if(!id||!/^sub_[A-Za-z0-9]+$/.test(id))return response({ok:true});
 // Fetch the current subscription, not the possibly out-of-order event payload.
 const observed=new Date().toISOString(),sub=await stripe('subscriptions/'+eq(id));
 const matches=await db('pnw_billing_customers?stripe_customer_id=eq.'+eq(String(sub.customer))+'&select=user_id');
 if(matches.length!==1)return response({ok:true});
 const prices=[env('STRIPE_MONTHLY_PRICE_ID'),env('STRIPE_ANNUAL_PRICE_ID')],item=sub.items?.data?.find((x:any)=>prices.includes(x.price?.id));
 if(!item)return response({ok:true});
 const period=Number(sub.current_period_end??item.current_period_end);if(!Number.isFinite(period)||period<=0)throw Error('Invalid subscription period');
  const paidThrough=new Date(period*1000).toISOString();
 // An atomic DB function rejects an older observation of the same subscription.
 await db('rpc/pnw_record_stripe_subscription','POST',{p_id:id,p_user:matches[0].user_id,p_status:sub.status,p_price:item.price.id,p_period:paidThrough,p_observed:observed});
 return response({ok:true});
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return response({error:'Method'},405);
 try{
  if(!/^(?:sk|rk)_live_/.test(stripeKey())||!serviceKey())return response({error:'Billing unavailable'},503);
  if(req.headers.has('stripe-signature'))return await webhook(req);
  if(req.headers.get('origin')!==origin)return response({error:'Origin'},403);
  const bearer=req.headers.get('authorization');
  if(!bearer?.startsWith('Bearer '))return response({error:'Authentication required'},401);
  const userRes=await fetch(api()+'/auth/v1/user',{headers:{apikey:env('SUPABASE_ANON_KEY'),Authorization:bearer}});
  if(!userRes.ok)return response({error:'Authentication required'},401);
  const user=await userRes.json();if(!user.id||!user.email_confirmed_at)return response({error:'Confirm email first'},403);
  const {action,plan}=await req.json();
  const [cfg]=await db('pnw_membership_config?id=eq.true&select=checkout_enabled');
  if(!cfg?.checkout_enabled)return response({error:'Billing not active'},503);
  let existing=await db('pnw_billing_customers?user_id=eq.'+eq(user.id)+'&select=stripe_customer_id');
  let customer=existing[0]?.stripe_customer_id;
  if(action==='portal'){
   if(!customer)return response({error:'No billing account'},400);
   const portal=await stripe('billing_portal/sessions',{customer,return_url:origin+'/'});
   return response({url:portal.url});
  }
  if(action!=='checkout'||!['monthly','annual'].includes(plan))return response({error:'Unknown plan'},400);
    if(await db('rpc/pnw_checkout_exempt','POST',{p_user:user.id})!==false)return response({error:'Your membership already includes full access'},403);
  const priceId=env(plan==='monthly'?'STRIPE_MONTHLY_PRICE_ID':'STRIPE_ANNUAL_PRICE_ID');
  if(!priceId||!env('STRIPE_WEBHOOK_SECRET'))return response({error:'Billing not configured'},503);
  const price=await stripe('prices/'+eq(priceId));
  if(!price.active||price.currency!=='usd'||price.unit_amount!==(plan==='monthly'?595:6000)||price.recurring?.interval!==(plan==='monthly'?'month':'year')||price.recurring?.interval_count!==1)return response({error:'Price mismatch'},503);
  if(!customer){
   const c=await stripe('customers',{email:user.email,'metadata[pnw_user_id]':user.id},'pnw-customer-'+user.id);
   await db('pnw_billing_customers','POST',{user_id:user.id,stripe_customer_id:c.id},'resolution=ignore-duplicates,return=minimal');
   existing=await db('pnw_billing_customers?user_id=eq.'+eq(user.id)+'&select=stripe_customer_id');customer=existing[0]?.stripe_customer_id;
   if(!customer)throw Error('No customer mapping');
  }
  const subs=await stripe('subscriptions?customer='+eq(customer)+'&status=all&limit=100');
  if(subs.data?.some((x:any)=>!['canceled','incomplete_expired'].includes(x.status))){
   const portal=await stripe('billing_portal/sessions',{customer,return_url:origin+'/'});return response({url:portal.url});
  }
  // Reuse any open checkout and a per-customer idempotency key to prevent parallel purchases.
  const opens=await stripe('checkout/sessions?customer='+eq(customer)+'&status=open&limit=10');
  if(opens.data?.[0]?.url)return response({url:opens.data[0].url});
  const checkout=await stripe('checkout/sessions',{mode:'subscription',customer,'line_items[0][price]':priceId,'line_items[0][quantity]':'1',client_reference_id:user.id,'subscription_data[metadata][pnw_user_id]':user.id,success_url:origin+'/?membership=success',cancel_url:origin+'/?membership=cancelled'},'pnw-checkout-'+user.id+'-'+Math.floor(Date.now()/900000));
  return response({url:checkout.url});
 }catch{console.error('PNW billing request failed (no user or payment details logged)');return response({error:'Billing temporarily unavailable'},503);}
});
