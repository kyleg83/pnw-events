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
STOCK_SEED={'trivia': ['1610890716171-6b1bb98ffd09', '1511512578047-dfb367046420', '1529156069898-49953e39b3ac'], 'celebrate': ['1467810563316-b5476525c0f9', '1530103862676-de8c9debad1d', '1492684223066-81342ee5ff30', '1513151233558-d860c5398176', '1511795409834-ef04bbd61622', '1514525253161-7a46d19cd819', '1501281668745-f7f57925c3b4', '1540575467063-178a50c2df87'], 'meditate': ['1506126613408-eca07ce68773', '1544367567-0f2fcb009e0b', '1510894347713-fc3ed6fdf539'], 'knit': ['1604881988970-b7a90a12e5b5', '1610992015732-2449b76344bc'], 'tech': ['1516321318423-f06f85e504b3', '1498050108023-c5249f4df085', '1517336714731-489689fd1ca8'], 'read': ['1521587760476-6c12a4b040da', '1495446815901-a7297e633e8d', '1481627834876-b7833e8f5570', '1507842217343-583bb7270b66', '1512820790803-83ca734da794'], 'art': ['1460661419201-fd4cecdf8a8b', '1513364776144-60967b0f800f', '1513475382585-d06e58bcb0e0'], 'music': ['1511671782779-c97d3d27a1d4', '1459749411175-04bf5292ceea', '1516280440614-37939bbacd81'], 'movie': ['1489599849927-2ee91cede3ba', '1517604931442-7e0c8ed2963c'], 'sport': ['1461896836934-ffe607ba8211', '1517649763962-0c623066013b', '1546519638-68e109498ffc'], 'outdoor': ['1441974231531-c6227db76b6e', '1507525428034-b723cf961d3e', '1501785888041-af3ef285b470', '1472396961693-142e6e269027'], 'food': ['1488459716781-31db52582fe9', '1504674900247-0877df9cc836', '1495474472287-4d71bcdd2085', '1535958636474-b021ee887b13'], 'school': ['1503676260728-1c00da094a0b', '1523580494863-6f3031224c94', '1523050854058-8df90110c9f1'], 'games': ['1632501641765-e568d28b0015', '1610890716171-6b1bb98ffd09', '1511512578047-dfb367046420'], 'family': ['1516627145497-ae6968895b74', '1511895426328-dc8714191300', '1502086223501-7ea6ecd79368'], 'community': ['1517457373958-b7bdd4587205', '1528605248644-14dd04022da1', '1515187029135-18ee286d815b', '1529156069898-49953e39b3ac']}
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
        for q in [queries[0],{'trivia':'pub quiz','celebrate':'fireworks','meditate':'meditation','knit':'knitting','tech':'computer training','music':'concert','movie':'cinema','sport':'basketball','outdoor':'forest trail','read':'library reading','art':'pottery','food':'farmers market','school':'classroom','games':'board games','family':'children activities','community':'community event'}[topic]]:
            try:
                for p in commons(q):candidates.setdefault(p["url"],p)
            except Exception as e: print("Commons query unavailable",topic,type(e).__name__)
            time.sleep(.2)
        # Static topic seed uses existing Unsplash photo IDs; verify every original
        # against its pixels, then add Commons photos if they are available.
        stock={}
        for ident in STOCK_SEED.get(topic,[]):
            url="https://images.unsplash.com/photo-"+ident+"?auto=format&fit=crop&w=720&q=80"
            stock[url]={"url":url,"page":url,"title":"Representative "+topic+" photograph","artist":"Unsplash contributor","license":"Unsplash license","licenseUrl":"https://unsplash.com/license"}
        print(f"{topic}: {len(candidates)} Commons candidates, {len(stock)} stock candidates",flush=True)
        candidates={**stock,**candidates}
        # Limit first pass; only verified photo assets enter the catalog.
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            good=[p for p in pool.map(verify_photo,list(candidates.values())[:30]) if p]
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
