"""Populate a public, attributed, topic-specific photography catalog; no user data accessed."""
import concurrent.futures,datetime as dt,html,importlib.util,json,os,re,time,urllib.parse,urllib.request
from pathlib import Path
spec=importlib.util.spec_from_file_location("fingerprint",Path(__file__).with_name("fingerprint-images.py"))
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
QUERIES={
 'trivia':['pub quiz trivia night','quiz competition team answering questions','board games dice table'],
 'celebrate':['New Year celebration fireworks','New Year party balloons confetti','New Year celebration party crowd'],
 'meditate':['group meditation mindfulness','yoga meditation outdoors','people meditating seated'],
 'knit':['knitting yarn hands needles','crochet yarn hands','knitting group workshop'],
 'tech':['computer workshop laptop','computer training library','person using laptop computer'],
 'music':['live concert musicians stage','jazz band performance','acoustic guitar performance'],
 'movie':['cinema theater auditorium','theatre performance stage','film screening audience'],
 'sport':['basketball game athlete','soccer game team','running race athletes'],
 'outdoor':['hiking forest trail Pacific Northwest','Washington state park forest lake','British Columbia park nature hiking'],
 'read':['library reading books people','public library reading room','book club reading'],
 'art':['painting art workshop','pottery workshop wheel','craft workshop artist'],
 'food':['farmers market fresh produce','craft brewery beer taproom','cafe coffee food market'],
 'school':['high school classroom students','university campus lecture students','graduation students'],
 'games':['board games table players','chess game player','lego building activity'],
 'family':['family children library storytime','children museum activity','family outdoor activity'],
 'community':['community gathering outdoor festival','public community event people','community center workshop']
}
UA="PNWEventsPhotoCatalog/1.0 (https://github.com/kyleg83/pnw-events; licensed photo attribution)"
def clean(s):return html.unescape(re.sub(r'<[^>]+>',' ',str(s or ''))).strip()[:220]
def commons(query):
    params={"action":"query","format":"json","generator":"search","gsrsearch":query+" filetype:bitmap","gsrnamespace":"6","gsrlimit":"50","prop":"imageinfo","iiprop":"url|mime|size|extmetadata","iiurlwidth":"640","iiextmetadatafilter":"LicenseShortName|LicenseUrl|Artist|ImageDescription","maxlag":"5"}
    req=urllib.request.Request("https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(params),headers={"User-Agent":UA})
    with urllib.request.urlopen(req,timeout=15) as res: data=json.load(res)
    out=[]
    for page in (data.get("query",{}).get("pages",{}) or {}).values():
        inf=(page.get("imageinfo") or [{}])[0]; meta=inf.get("extmetadata",{}); get=lambda k:clean((meta.get(k) or {}).get("value"))
        license=get("LicenseShortName"); artist=get("Artist")
        if not re.match(r"^(CC BY(?:-SA)? [1-4]\.\d|CC0|Public domain)",license,re.I):continue
        if inf.get("mime")!="image/jpeg" or not inf.get("width") or not inf.get("height") or inf["width"]<400 or inf["height"]<250 or inf["width"]/inf["height"]<1.1:continue
        label=clean(page.get("title","").removeprefix("File:"))
        if re.search(r'\b(map|logo|poster|diagram|illustration|drawing|screenshot|flag|painting by|scanned|stamp|icon)\b',label,re.I):continue
        url=inf.get("thumburl") or inf.get("url")
        if not url or not url.startswith("https://upload.wikimedia.org/"):continue
        out.append({"url":url,"page":inf.get("descriptionurl"),"title":label,"artist":artist or "Wikimedia Commons contributor","license":license,"licenseUrl":get("LicenseUrl")})
    return out
def verify_photo(photo):
    fp=mod.verify(photo["url"])
    if fp.get("unavailable"):return None
    return {**photo,"hash":fp["hash"],"rgb":fp["rgb"]}
def main():
    base=os.environ["SUPABASE_URL"].rstrip("/")+"/rest/v1/app_photo_catalog"
    key=os.environ["SUPABASE_SECRET_KEY"]
    headers={"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json","Prefer":"resolution=merge-duplicates,return=minimal"}
    total=0
    for topic,queries in QUERIES.items():
        candidates={}
        for q in queries:
            try:
                for p in commons(q):candidates.setdefault(p["url"],p)
            except Exception as e: print("Commons query unavailable",topic,type(e).__name__)
            time.sleep(.2)
        # Limit first pass; only verified photo assets enter the catalog.
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            good=[p for p in pool.map(verify_photo,list(candidates.values())[:45]) if p]
        distinct={p["rgb"]:p for p in good}
        photos=list(distinct.values())
        if photos:
            data=json.dumps({"topic":topic,"photos":photos,"updated_at":dt.datetime.now(dt.timezone.utc).isoformat()}).encode()
            req=urllib.request.Request(base+"?on_conflict=topic",data=data,headers=headers,method="POST")
            with urllib.request.urlopen(req,timeout=20):pass
        total+=len(photos)
        print(f"{topic}: {len(photos)} verified photos",flush=True)
    print(f"Catalog: {total} verified photographs",flush=True)
    if total<30:raise RuntimeError("Photo catalog did not populate; previous catalog retained")
if __name__=="__main__":main()
