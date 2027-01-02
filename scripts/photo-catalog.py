"""Populate a public, attributed, topic-specific photography catalog; no user data accessed."""
import concurrent.futures,datetime as dt,html,importlib.util,json,os,re,time,urllib.parse,urllib.request,urllib.error
from pathlib import Path
spec=importlib.util.spec_from_file_location("fingerprint",Path(__file__).with_name("fingerprint-images.py"))
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
QUERIES={'swimming': ['swimming', 'swim competition'], 'basketball': ['basketball', 'basketball game'], 'football': ['American football', 'flag football'], 'soccer': ['association football', 'soccer'], 'baseball': ['baseball', 'softball'], 'hockey': ['ice hockey', 'hockey'], 'volleyball': ['volleyball', 'beach volleyball'], 'wrestling': ['wrestling match', 'wrestling'], 'running': ['marathon', 'running race'], 'cycling': ['cycling race', 'mountain biking'], 'hiking': ['hiking', 'hikers'], 'pickleball': ['pickleball', 'pickleball court'], 'tennis': ['tennis match', 'badminton'], 'skating': ['ice skating', 'roller skating'], 'snow': ['skiing', 'snowboarding'], 'paddle': ['kayaking', 'canoeing'], 'fishing': ['fishing', 'fly fishing'], 'golf': ['golf', 'disc golf'], 'gymnastics': ['gymnastics', 'cheerleading'], 'martial': ['karate', 'judo'], 'trivia': ['pub quiz', 'quiz competition'], 'knit': ['knitting', 'crochet'], 'meditate': ['meditation', 'yoga'], 'tech': ['computer class', 'robotics'], 'read': ['book reading', 'library reading'], 'market': ['farmers market', 'market stalls'], 'brewery': ['beer garden', 'brewery'], 'theater': ['theatre performance', 'stage play'], 'movie': ['cinema auditorium', 'movie theater'], 'music': ['live concert', 'jazz concert'], 'dance': ['dance performance', 'ballet'], 'art': ['art workshop', 'pottery'], 'museum': ['museum exhibition', 'museum interior'], 'celebrate': ['fireworks', 'New Year celebration'], 'games': ['board game', 'chess game'], 'food': ['cooking class', 'food market'], 'outdoor': ['forest trail', 'nature park'], 'family': ['family activities', 'children playing'], 'school': ['classroom', 'graduation'], 'sport': ['sport competition', 'athletics'], 'community': ['community festival', 'community gathering']}
TERMS={'swimming': 'swim|aquatic|water polo|pool|polar plunge', 'basketball': 'basketball|hoop', 'football': 'american football|gridiron|flag football', 'soccer': 'soccer|association football|futsal', 'baseball': 'baseball|softball', 'running': 'running|runner|marathon|5k|10k|road race|cross.country', 'cycling': 'cycl|bicycl|mountain bik|bmx', 'hiking': 'hik|trek|trail walk', 'skating': 'skating|skateboarding|skater', 'snow': 'skiing|snowboard|snowshoe', 'paddle': 'kayak|canoe|paddleboard|paddler', 'fishing': 'fish|angl', 'gymnastics': 'gymnast|cheerlead', 'martial': 'karate|judo|taekwondo|martial arts', 'trivia': 'trivia|pub quiz|quiz night|quiz competition|bingo', 'knit': 'knit|crochet|quilt|sewing|yarn', 'meditate': 'meditat|yoga|mindfulness|tai chi', 'tech': 'computer|laptop|coding|robotics|typing', 'read': 'book|reading|storytime|library', 'market': 'market|produce stall', 'brewery': 'brew|taproom|beer|wine|cidery', 'theater': 'theat|stage play|musical|comedy|performing arts', 'movie': 'movie|cinema|film screening', 'music': 'concert|musician|live music|jazz|orchestra', 'dance': 'dance|ballet', 'art': 'art|craft|paint|potter|ceramic|gallery|exhibit', 'museum': 'museum|heritage exhibit', 'celebrate': 'confetti|balloon|firework|festival|celebrat|new year', 'games': 'board game|chess|lego|gaming', 'food': 'cooking|food|restaurant|coffee|cafe', 'outdoor': 'park|forest|trail|nature', 'family': 'family|children|kids|parent', 'school': 'school|classroom|campus|university|graduation', 'sport': 'sport|athlet|competition', 'community': 'community|gathering|public event|workshop|festival'}
UA="PNWEventsPhotoCatalog/1.0 (https://github.com/kyleg83/pnw-events; licensed photo attribution)"
def clean(s):return html.unescape(re.sub(r'<[^>]+>',' ',str(s or ''))).strip()[:220]
def commons(query):
    params={"action":"query","format":"json","generator":"search","gsrsearch":query+" filetype:bitmap","gsrnamespace":"6","gsrlimit":"40","prop":"imageinfo","iiprop":"url|mime|size|extmetadata","iiurlwidth":"600","iiextmetadatafilter":"LicenseShortName|LicenseUrl|Artist|ImageDescription","maxlag":"5"}
    req=urllib.request.Request("https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(params),headers={"User-Agent":UA})
    with urllib.request.urlopen(req,timeout=15) as res: data=json.load(res)
    out=[]
    for page in (data.get("query",{}).get("pages",{}) or {}).values():
        inf=(page.get("imageinfo") or [{}])[0]; meta=inf.get("extmetadata",{}); get=lambda k:clean((meta.get(k) or {}).get("value"))
        license=get("LicenseShortName"); artist=get("Artist")
        if not re.match(r"^(CC BY(?:-SA)? [1-4]\.\d|CC0|Public domain)",license,re.I):continue
        if inf.get("mime")!="image/jpeg" or not inf.get("width") or not inf.get("height") or inf["width"]<400 or inf["height"]<250 or inf["width"]/inf["height"]<0.75:continue
        label=clean(page.get("title","").removeprefix("File:"))
        description=get("ImageDescription")
        if re.search(r'\b(map|logo|poster|diagram|illustration|drawing|screenshot|flag|painting by|scanned|stamp|icon)\b',label,re.I):continue
        url=inf.get("thumburl") or inf.get("url")
        if not url or not url.startswith("https://upload.wikimedia.org/"):continue
        out.append({"url":url,"page":inf.get("descriptionurl"),"title":label,"description":description,"artist":artist or "Wikimedia Commons contributor","license":license,"licenseUrl":get("LicenseUrl")})
    return out

BAD=re.compile(r"\b(?:logo|poster|diagram|illustration|drawing|screenshot|flag|map|stamp|icon|artifact|artefact|specimen|excavation)\b",re.I)
def relevant(topic,p):
    label=str(p.get("title") or "")+" "+str(p.get("description") or "")
    return bool(re.search(TERMS.get(topic,topic),label,re.I) and not BAD.search(label) and re.match(r"^(?:CC BY(?:-SA)? [1-4]\.\d|CC0|Public domain)",str(p.get("license") or ""),re.I) and p.get("page") and (p.get("licenseUrl") or re.match(r"^(?:CC0|Public domain)",str(p.get("license") or ""),re.I)))
def fingerprint_photo(photo):
    # Respect Wikimedia rate limits. Same descriptive contact UA used for API and image.
    try:
        url=photo["url"]
        if not url.startswith("https://upload.wikimedia.org/"):return None
        req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":"image/jpeg,image/*;q=0.8"})
        with urllib.request.urlopen(req,timeout=7) as res:
            if not res.geturl().startswith("https://upload.wikimedia.org/"):return None
            if int(res.headers.get("Content-Length") or 0)>mod.MAX_BYTES:return None
            data=res.read(mod.MAX_BYTES+1)
        if len(data)>mod.MAX_BYTES:return None
        return {**photo,**mod.fingerprint(data)}
    except urllib.error.HTTPError as exc:
        if exc.code==429:
            # Stop this run rather than hammer the media host.
            raise RuntimeError("Wikimedia rate limit; retaining the existing catalog") from None
        return None
    except Exception:return None
def valid_fingerprint(p):
    return bool(re.fullmatch(r"[0-9a-f]{16}",str(p.get("hash") or ""),re.I) and re.fullmatch(r"[0-9a-f]{384}",str(p.get("rgb") or ""),re.I))
def duplicate(a,b):
    if a.get("url")==b.get("url") or a.get("rgb")==b.get("rgb"):return True
    try:return (int(a["hash"],16)^int(b["hash"],16)).bit_count()<=5 and sum(abs(x-y) for x,y in zip(bytes.fromhex(a["rgb"]),bytes.fromhex(b["rgb"])))/192<=12
    except (ValueError,TypeError,KeyError):return False
def main():
    base=os.environ["SUPABASE_URL"].rstrip("/")+"/rest/v1/app_photo_catalog"
    key=os.environ["SUPABASE_SECRET_KEY"]
    headers={"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json","Prefer":"resolution=merge-duplicates,return=minimal"}
    with urllib.request.urlopen(urllib.request.Request(base+"?select=topic,photos",headers=headers),timeout=20) as res:
        existing={row["topic"]:row.get("photos") or [] for row in json.load(res)}
    total_added=0;attempted=0;limited=False;limit=180
    topics=list(QUERIES)
    # Rotate starting point weekly, so a rate-limited week does not always favor sports.
    shift=(int(os.environ.get("GITHUB_RUN_NUMBER","0"))*7+dt.datetime.now(dt.timezone.utc).isocalendar().week*7)%len(topics)
    rotated=topics[shift:]+topics[:shift]
    count=lambda t:sum(1 for x in existing.get(t,[]) if isinstance(x,dict) and valid_fingerprint(x) and relevant(t,x))
    for topic in sorted(rotated,key=count):
        prior=existing.get(topic,[])
        good=[p for p in prior if isinstance(p,dict) and valid_fingerprint(p) and relevant(topic,p)]
        if len(good)>=24:continue
        candidates={}
        for q in QUERIES[topic]:
            try:
                for p in commons(q):
                    if relevant(topic,p):candidates.setdefault(p["url"],p)
            except urllib.error.HTTPError as exc:
                print(f"{topic}: Commons HTTP {exc.code}",flush=True)
                if exc.code==429:limited=True;break
            except Exception as exc:print(f"{topic}: Commons query unavailable ({type(exc).__name__})",flush=True)
            time.sleep(.55)
        if limited:break
        additions=[];topic_attempts=0
        for p in list(candidates.values()):
            if attempted>=limit or topic_attempts>=10 or len(additions)>=4 or len(good)+len(additions)>=24:break
            if any(p["url"]==x.get("url") for x in prior+additions if isinstance(x,dict)):continue
            attempted+=1;topic_attempts+=1
            try: v=fingerprint_photo(p)
            except RuntimeError:limited=True;break
            time.sleep(.45)
            if v and valid_fingerprint(v) and not any(duplicate(v,x) for x in good+additions):additions.append(v)
        # Never replace a whole category with a tiny refresh. Retain every existing
        # record (the app independently enforces semantic relevance/licensing).
        if additions:
            merged=prior+additions
            data=json.dumps({"topic":topic,"photos":merged,"updated_at":dt.datetime.now(dt.timezone.utc).isoformat()}).encode()
            req=urllib.request.Request(base+"?on_conflict=topic",data=data,headers=headers,method="POST")
            with urllib.request.urlopen(req,timeout=20):pass
            existing[topic]=merged;total_added+=len(additions)
        print(f"{topic}: {len(good)} existing relevant, {len(additions)} added, {len(candidates)} candidates",flush=True)
        if limited or attempted>=limit:break
    counts={t:sum(1 for p in existing.get(t,[]) if isinstance(p,dict) and valid_fingerprint(p) and relevant(t,p)) for t in QUERIES}
    print(f"Catalog refresh: {total_added} new unique photographs, {sum(counts.values())} relevant verified photographs across {sum(n>0 for n in counts.values())}/{len(counts)} topics; {attempted} downloads attempted; rate limited={limited}",flush=True)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as out:
            out.write("## Licensed activity photo catalog\n\n"+f"New verified photos: {total_added}; total relevant verified photos: {sum(counts.values())}; topics covered: {sum(n>0 for n in counts.values())}/{len(counts)}; rate limited: {limited}. Existing records preserved.\n\n"+"| Activity | Relevant verified photos |\n|---|---:|\n"+"".join(f"| {t} | {n} |\n" for t,n in counts.items()))
    # Low coverage is visible in the summary, not a misleading all-or-nothing error.
    if not total_added and not sum(counts.values()):raise RuntimeError("No relevant verified photos available; prior catalog retained")
if __name__=="__main__":main()
