// Geoapify free plan; no paid fallback or billing upgrade.
// Authentication is checked before contacting Geoapify. No origin is persisted.
import { createClient } from "npm:@supabase/supabase-js@2";
const APP_ORIGIN = "https://kyleg83.github.io";
const cors = {
  "Access-Control-Allow-Origin": APP_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};
const respond = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {status,headers:{...cors,"Content-Type":"application/json"}});
type Point = {lat: number; lon: number};
type Location = {query: string; city: string; region: string; street?: string; precise?: boolean; lat?: number; lon?: number};
function validPoint(a: unknown,b: unknown): boolean {
  return typeof a==="number"&&typeof b==="number"&&Number.isFinite(a)&&Number.isFinite(b)&&a>=46.5&&a<=50.5&&b>=-124.5&&b<=-120;
}
function location(x: unknown): Location | null {
  if(typeof x!=="object"||!x)return null;
  const y=x as Record<string,unknown>;
  if(typeof y.query!=="string"||y.query.length<2||y.query.length>500||typeof y.city!=="string"||y.city.length>80||!["WA","BC"].includes(String(y.region)))return null;
  return {query:y.query.trim(),city:y.city,region:String(y.region),street:typeof y.street==="string"?y.street.trim().slice(0,200):"",precise:y.precise===true,lat:typeof y.lat==="number"?y.lat:undefined,lon:typeof y.lon==="number"?y.lon:undefined};
}
const country=(x:Location)=>x.region==="BC"?"ca":"us";
function normalized(x:unknown){return String(x??"").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g,"");}
async function request(url:URL) {
  const res=await fetch(url,{signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw new Error(res.status===429?"quota":"unavailable");
  return await res.json();
}
async function geocode(x:Location,key:string,origin:boolean):Promise<Point|null> {
  const url=new URL("https://api.geoapify.com/v1/geocode/search");
  url.search=new URLSearchParams({text:x.query,format:"json",limit:"5",filter:"countrycode:"+country(x),apiKey:key}).toString();
  const json=await request(url);
  for(const r of (json.results??[])) {
    if(!validPoint(r.lat,r.lon)||String(r.country_code).toLowerCase()!==country(x))continue;
    const conf=Number(r.rank?.confidence??0);
    if(conf<0.55)continue;
    if(x.region==="WA"&&r.state_code&&r.state_code!=="WA")continue;
    if(x.region==="BC"&&r.state_code&&r.state_code!=="BC")continue;
    // Disallow city/region/postcode results as a verified address or venue.
    if(!["building","street","amenity"].includes(r.result_type))continue;
    if(origin&&x.street) {
      const number=x.street.match(/^\s*(\d+[A-Za-z]?)\b/)?.[1];
      if(number&&normalized(r.housenumber)!==normalized(number))continue;
      if(!number&&r.result_type==="street")continue;
    }
    // Reject unexpected distances from the intended town instead of routing to
    // similarly named venues in another region.
    if(validPoint(x.lat,x.lon)&&Math.hypot((r.lat-x.lat!)*111,(r.lon-x.lon!)*73)>25)continue;
    return {lat:r.lat,lon:r.lon};
  }
  return null;
}
async function resolve(x:Location,key:string,origin:boolean):Promise<{p:Point,exact:boolean}|null> {
  if(origin?!!x.street:x.precise) {
    const p=await geocode(x,key,origin);
    if(p)return {p,exact:true};
  }
  return validPoint(x.lat,x.lon)?{p:{lat:x.lat!,lon:x.lon!},exact:false}:null;
}
// One request per signed-in user every two seconds per warm instance; provider's
// free plan enforces its hard daily quota even across cold starts.
const lastRequest=new Map<string,number>();
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST"||req.headers.get("origin")!==APP_ORIGIN)return respond({ok:false,error:"not allowed"},403);
  const token=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");
  if(!token)return respond({ok:false,error:"sign in"},401);
  const supabase=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await supabase.auth.getUser(token);
  if(error||!user)return respond({ok:false,error:"sign in"},401);
  const now=Date.now();
  if(now-(lastRequest.get(user.id)??0)<2000)return respond({ok:false,error:"slow down"},429);
  if(lastRequest.size>1000)for(const [id,at] of lastRequest)if(now-at>60000)lastRequest.delete(id);
  lastRequest.set(user.id,now);
  const key=Deno.env.get("GEOAPIFY_API_KEY");
  if(!key)return respond({ok:false,error:"not configured"},503);
  try {
    const body=await req.text();if(body.length>4096)return respond({ok:false,error:"invalid request"},400);
    const raw=JSON.parse(body),a=location(raw.origin),b=location(raw.destination);
    if(!a||!b)return respond({ok:false,error:"invalid location"},400);
    const origin=await resolve(a,key,true),destination=await resolve(b,key,false);
    if(!origin||!destination)return respond({ok:false,error:"location not found"},422);
    const url=new URL("https://api.geoapify.com/v1/routing");
    url.search=new URLSearchParams({waypoints:origin.p.lat+","+origin.p.lon+"|"+destination.p.lat+","+destination.p.lon,mode:"drive",format:"geojson",apiKey:key}).toString();
    const json=await request(url),time=Number(json.features?.[0]?.properties?.time);
    if(!Number.isFinite(time)||time<0||time>86400)return respond({ok:false,error:"route not found"},422);
    return respond({ok:true,minutes:Math.max(1,Math.round(time/60)),originExact:origin.exact,destinationExact:destination.exact});
  }catch(e){return respond({ok:false,error:e instanceof Error&&e.message==="quota"?"free quota reached":"route unavailable"},503);}
});
