"""Populate a public, attributed, topic-specific photography catalog; no user data accessed."""
import concurrent.futures,datetime as dt,html,importlib.util,json,os,re,time,urllib.parse,urllib.request
from pathlib import Path
spec=importlib.util.spec_from_file_location("fingerprint",Path(__file__).with_name("fingerprint-images.py"))
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
QUERIES={'swimming': ['swimming competition swimmers pool freestyle', 'open water swimming swimmers', 'swimming pool swimmers'], 'basketball': ['basketball game players court', 'basketball player shooting basket', 'women basketball game'], 'football': ['American football players game', 'flag football game players', 'American football field game'], 'soccer': ['association football soccer players match', 'soccer game players field', 'futsal match'], 'baseball': ['baseball game players pitcher', 'softball game players', 'baseball batting'], 'hockey': ['ice hockey game players rink', 'hockey player skating', 'ice hockey match'], 'volleyball': ['volleyball game players court', 'beach volleyball game', 'volleyball competition'], 'wrestling': ['wrestling match athletes mat', 'freestyle wrestling competition', 'wrestling takedown'], 'running': ['running race athletes', 'marathon runners road race', 'cross country running race'], 'cycling': ['cycling bicycle race cyclists', 'mountain biking riders trail', 'cycling road race'], 'hiking': ['hikers hiking forest trail', 'hiking trail hikers mountains', 'trekking hikers'], 'pickleball': ['pickleball players court', 'pickleball tournament match', 'pickleball game'], 'tennis': ['tennis match player court', 'badminton game', 'tennis players'], 'skating': ['ice skating people rink', 'skateboarding skate park', 'roller skating people'], 'snow': ['skiing skiers snow', 'snowboarding snowboarders', 'snowshoeing trail'], 'paddle': ['kayaking paddlers sea', 'canoeing people lake', 'paddleboarding water'], 'fishing': ['fishing angler river', 'fly fishing anglers', 'fishing boat fisherman'], 'golf': ['golf player course', 'disc golf players', 'golf swing'], 'gymnastics': ['gymnastics athlete competition', 'gymnastics floor exercise', 'cheerleading team performance'], 'martial': ['karate martial arts tournament', 'judo match', 'taekwondo competition'], 'trivia': ['pub quiz trivia night people', 'quiz competition teams', 'music bingo game'], 'knit': ['knitting hands needles yarn', 'crochet yarn hands', 'quilting sewing group'], 'meditate': ['group meditation mindfulness', 'yoga group practice', 'tai chi outdoors'], 'tech': ['computer workshop laptop training', 'computer class students', 'robotics workshop'], 'read': ['book club people reading books', 'library reading room people', 'storytime reading books'], 'market': ['farmers market produce stalls', 'artisan market craft fair', 'outdoor market vendors'], 'brewery': ['brewery taproom craft beer', 'beer tasting glasses brewery', 'wine tasting vineyard'], 'theater': ['theatre stage play actors', 'musical theater performance', 'comedy improv stage'], 'movie': ['cinema auditorium film screening', 'movie theater audience', 'film screening cinema'], 'music': ['live concert musicians stage', 'jazz band performance', 'acoustic music concert'], 'dance': ['dance performance dancers', 'ballet dancers stage', 'ballroom dancing'], 'art': ['painting art workshop', 'pottery workshop wheel', 'craft artists workshop'], 'museum': ['museum exhibition interior visitors', 'heritage museum exhibit', 'science museum visitors'], 'celebrate': ['fireworks celebration festival', 'New Year balloons confetti celebration', 'festival crowds'], 'games': ['board game players chess', 'lego building activity', 'chess game player'], 'food': ['cafe coffee restaurant food', 'cooking class food', 'food truck market'], 'outdoor': ['forest trail Pacific Northwest park', 'Washington state park forest lake', 'British Columbia park nature'], 'family': ['family children activity outdoors', 'children museum activity', 'family outdoor activity'], 'school': ['high school classroom students', 'university campus lecture', 'graduation students'], 'sport': ['sports athletes competition', 'sports training athletes', 'athletics competition'], 'community': ['community gathering public event', 'community workshop people', 'community festival']}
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
        description=get("ImageDescription")
        if re.search(r'\b(map|logo|poster|diagram|illustration|drawing|screenshot|flag|painting by|scanned|stamp|icon)\b',label,re.I):continue
        url=inf.get("thumburl") or inf.get("url")
        if not url or not url.startswith("https://upload.wikimedia.org/"):continue
        out.append({"url":url,"page":inf.get("descriptionurl"),"title":label,"description":description,"artist":artist or "Wikimedia Commons contributor","license":license,"licenseUrl":get("LicenseUrl")})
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
            time.sleep(.35)
        # Match descriptions before spending time on fingerprinting. Generic stock
        # labels are not sufficient evidence of the photographed activity.
        terms={
         "swimming":r"swim|aquatic|water polo|pool|polar plunge","basketball":r"basketball|hoop","football":r"american football|gridiron|flag football","soccer":r"soccer|association football|futsal","baseball":r"baseball|softball","running":r"running|runner|marathon|5k|10k|road race|cross.country","cycling":r"cycl|bicycl|mountain bik|bmx","hiking":r"hik|trek|trail walk","trivia":r"trivia|pub quiz|quiz competition|bingo","read":r"book|reading|storytime|librar","tech":r"computer|laptop|coding|robotics","market":r"market|produce stall","brewery":r"brew|taproom|beer|wine|cidery","theater":r"theat|stage play|musical|comedy|performing arts","movie":r"movie|cinema|film screening","community":r"community|gathering|public event|workshop|festival","art":r"art|craft|paint|potter|ceramic|gallery|exhibit","meditate":r"meditat|yoga|mindfulness|tai chi","knit":r"knit|crochet|quilting|sewing|yarn","celebrate":r"confetti|balloon|firework|festival|celebrat|new year","snow":r"ski|snowboard|snowshoe","paddle":r"kayak|canoe|paddle|rowing","martial":r"karate|judo|taekwondo|martial arts|boxing","skating":r"skating|skateboard","gymnastics":r"gymnast|cheerlead","outdoor":r"park|forest|trail|nature|outdoor","food":r"food|restaurant|cafe|coffee|cooking","family":r"family|child|kid","school":r"school|college|university|classroom|graduation","games":r"board game|chess|lego|puzzle","sport":r"sport|athlet|fitness|competition"
        }.get(topic,topic)
        matched=[p for p in candidates.values() if re.search(terms,p["title"]+" "+p.get("description",""),re.I) and (p.get("licenseUrl") or re.match(r"^(CC0|Public domain)",p["license"],re.I)) and not re.search(r"\b(?:logo|poster|diagram|illustration|drawing|screenshot|flag|map|stamp|icon|artifact|artefact)\b",p["title"],re.I)]
        print(f"{topic}: {len(matched)} activity-matched Commons candidates",flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            good=[p for p in pool.map(verify_photo,matched[:45]) if p]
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