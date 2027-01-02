"""Verify public event photos after synchronization. No event or image URL is deleted."""
import concurrent.futures
import datetime as dt
import io
import html
import re
from html.parser import HTMLParser
import ipaddress
import json
import math
import os
import socket
import statistics
import urllib.parse
import urllib.request
from PIL import Image, ImageOps

VERSION = 1
MAX_BYTES = 8 * 1024 * 1024
MAX_URLS = 240
Image.MAX_IMAGE_PIXELS = 25_000_000
COS = [[math.cos(math.pi * (2*x+1)*u/64) for x in range(32)] for u in range(8)]

def fingerprint(data):
    with Image.open(io.BytesIO(data)) as original:
        if original.width * original.height > Image.MAX_IMAGE_PIXELS:
            raise ValueError("oversized image")
        im = ImageOps.exif_transpose(original).convert("RGBA")
        bg = Image.new("RGBA", im.size, "white")
        bg.alpha_composite(im)
        im = bg.convert("RGB")
        small = im.resize((8,8), Image.Resampling.LANCZOS)
        rgb = small.tobytes().hex()
        gray = list(im.convert("L").resize((32,32), Image.Resampling.LANCZOS).getdata())
        horizontal = [[sum(gray[y*32+x]*COS[u][x] for x in range(32)) for u in range(8)] for y in range(32)]
        coeff = [sum(horizontal[y][u]*COS[v][y] for y in range(32)) for v in range(8) for u in range(8)][1:]
        median = statistics.median(coeff)
        h = 0
        for c in coeff:
            h = (h << 1) | int(c > median + 0.000001)
        return {"hash": f"{h:016x}", "rgb": rgb}

def public_url(url):
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ("http","https") or not p.hostname or p.username or p.password or p.port not in (None,80,443):
        raise ValueError("not a public HTTP image")
    if not all(ipaddress.ip_address(x[4][0]).is_global for x in socket.getaddrinfo(p.hostname, p.port or (443 if p.scheme=="https" else 80), type=socket.SOCK_STREAM)):
        raise ValueError("non-public address")
    return url

class PublicRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, public_url(newurl))

def verify(url):
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    record = {"v": VERSION, "url": url, "checked": now}
    try:
        # Separate client: database credentials are never sent to image hosts.
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), PublicRedirect())
        req = urllib.request.Request(public_url(url), headers={"User-Agent":"PNW-Event-Image-Verifier/1.0","Accept":"image/*"})
        with opener.open(req, timeout=8) as res:
            if int(res.headers.get("Content-Length") or 0) > MAX_BYTES:
                raise ValueError("oversized file")
            data = res.read(MAX_BYTES+1)
            if len(data)>MAX_BYTES:
                raise ValueError("oversized file")
        return {**record, **fingerprint(data)}
    except Exception:
        return {**record, "unavailable": True}

def fresh(meta, url):
    try:
        if meta.get("v") != VERSION or meta.get("url") != url:
            return False
        age = dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(meta["checked"])
        return age < dt.timedelta(hours=12 if meta.get("unavailable") else 168)
    except (AttributeError, ValueError, KeyError, TypeError):
        return False

def normalized_title(value):
    return re.sub(r"[^\w]+", " ", html.unescape(str(value or "")).casefold()).strip()

def same_event_title(expected, actual):
    a, b = normalized_title(expected), normalized_title(actual)
    return bool(a and b and (a == b or (len(a) >= 12 and b.startswith(a + " "))))

class EventPageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta = {}
        self.ld = []
        self.in_ld = False
        self.buffer = []
    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "meta":
            key = d.get("property") or d.get("name")
            if key and d.get("content"):
                self.meta.setdefault(key.casefold(), d["content"])
        if tag == "script" and (d.get("type") or "").lower() == "application/ld+json":
            self.in_ld = True
            self.buffer = []
    def handle_data(self, data):
        if self.in_ld:
            self.buffer.append(data)
    def handle_endtag(self, tag):
        if tag == "script" and self.in_ld:
            try:
                self.ld.append(json.loads("".join(self.buffer)))
            except (ValueError, TypeError):
                pass
            self.in_ld = False

def image_candidates(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for v in value:
            yield from image_candidates(v)
    elif isinstance(value, dict):
        for key in ("contentUrl", "url", "thumbnailUrl"):
            if value.get(key):
                yield from image_candidates(value[key])

def event_nodes(value):
    if isinstance(value, list):
        for item in value:
            yield from event_nodes(item)
    elif isinstance(value, dict):
        types = value.get("@type", [])
        if isinstance(types, str):
            types = [types]
        if any(t.rsplit("/", 1)[-1].lower().endswith("event") for t in types if isinstance(t, str)):
            yield value
        for key in ("@graph", "mainEntity", "itemListElement", "item"):
            if key in value:
                yield from event_nodes(value[key])

def specific_page(url):
    p = urllib.parse.urlsplit(url)
    path = p.path.rstrip("/")
    if not p.hostname or p.scheme not in ("http", "https"):
        return False
    if p.hostname.lower().endswith(("google.com", "facebook.com", "instagram.com")):
        return False
    if re.search(r"\.(?:ics|ical|xml|rss|pdf)$", path, re.I):
        return False
    return len(path.split("/")) >= 3 and not re.search(r"/(?:events?|calendar|event-directory|news|agenda|home)$", path, re.I)

def publisher_candidates(page_html, page_url, title, date):
    parser = EventPageParser()
    parser.feed(page_html)
    urls = []
    for root in parser.ld:
        for event in event_nodes(root):
            start = event.get("startDate")
            if not same_event_title(title, event.get("name")):
                continue
            if not isinstance(start, str) or not re.match(r"^\d{4}-\d\d-\d\d", start) or start[:10] != date:
                continue
            urls.extend(image_candidates(event.get("image")))
    # Page-title match plus an event-specific detail URL; never scrape site's
    # generic OG photo or use an image from a calendar index.
    if not urls and specific_page(page_url) and same_event_title(title, parser.meta.get("og:title")):
        urls.extend([parser.meta.get("og:image"), parser.meta.get("twitter:image")])
    for raw in urls:
        if not isinstance(raw, str) or not raw:
            continue
        url = urllib.parse.urljoin(page_url, raw)
        p = urllib.parse.urlsplit(url)
        if p.scheme not in ("https", "http") or re.search(r"(?:placeholder|default[-_]?image|site[-_]?banner|logo|favicon|spacer|social[-_]?share)", p.path, re.I):
            continue
        yield url

def discover_publisher_photo(row):
    url = row.get("url") or ""
    if not specific_page(url):
        return None
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), PublicRedirect())
        req = urllib.request.Request(public_url(url), headers={"User-Agent":"PNW-Event-Image-Verifier/1.1", "Accept":"text/html"})
        with opener.open(req, timeout=6) as res:
            final_url = res.geturl()
            if not specific_page(final_url) or "html" not in res.headers.get("Content-Type", "").lower():
                return None
            raw = res.read(1_000_001)
            if len(raw) > 1_000_000:
                return None
            markup = raw.decode(res.headers.get_content_charset() or "utf-8", errors="replace")
        for candidate in list(dict.fromkeys(publisher_candidates(markup, final_url, row["title"], row["event_date"])))[:3]:
            record = verify(candidate)
            if not record.get("unavailable"):
                # Provenance is recorded only if JSON-LD confirms exact title, date and image.
                parser=EventPageParser();parser.feed(markup)
                if any(normalized_title(ev.get("name"))==normalized_title(row["title"]) and str(ev.get("startDate") or "")[:10]==row["event_date"] and candidate in [urllib.parse.urljoin(final_url,i) for i in image_candidates(ev.get("image"))] for root in parser.ld for ev in event_nodes(root)):
                    record["publisher"]={"title":row["title"],"date":row["event_date"],"page":final_url,"source":url}
                return candidate, record
    except Exception:
        pass
    return None


def main():
    base = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/events"
    key = os.environ["SUPABASE_SECRET_KEY"]
    headers = {"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json","Prefer":"return=minimal"}
    # Include yesterday to account for UTC vs. North American local midnight.
    earliest = (dt.datetime.now(dt.timezone.utc).date()-dt.timedelta(days=1)).isoformat()
    def db(method, params, body=None):
        req = urllib.request.Request(base+"?"+urllib.parse.urlencode(params), data=None if body is None else json.dumps(body).encode(), headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=20) as res:
            return json.load(res) if method=="GET" else None
    # Enrich a bounded set of upcoming events that lack images, after normal sync.
    # No credentials reach external hosts, and no existing event image is replaced.
    try:
        missing=[]
        for offset in range(0,3000,500):
            batch=db("GET", {"select":"id,title,url,event_date,image_url","event_date":"gte."+earliest,"or":"(image_url.is.null,image_url.eq.)","order":"event_date.asc,id.asc","limit":"500","offset":str(offset)})
            missing.extend(batch)
            if len(batch)<500:break
        eligible = [r for r in missing if specific_page(r.get("url") or "")]
        # Directory links, search URLs, and duplicates are not event detail pages.
        counts = {}
        for row in eligible:
            counts[row["url"]] = counts.get(row["url"], 0) + 1
        eligible = [r for r in eligible if counts[r["url"]] == 1][:60]
        enriched = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            for row, found in zip(eligible, pool.map(discover_publisher_photo, eligible)):
                if not found:
                    continue
                url, record = found
                try:
                    db("PATCH", {"id":"eq."+str(row["id"]), "url":"eq."+row["url"],
                        "or":"(image_url.is.null,image_url.eq.)"}, {"image_url":url,"image_visual":record})
                    enriched += 1
                except Exception as exc:
                    print("Publisher photo write skipped:", type(exc).__name__)
        print(f"Publisher event photographs: {enriched} added from {len(eligible)} eligible detail pages.")
    except Exception as exc:
        print("Publisher photo discovery skipped:", type(exc).__name__)
    by_url = {}
    for offset in range(0, 100_000, 500):
        rows = db("GET", {"select":"id,image_url,image_visual","event_date":"gte."+earliest,"image_url":"like.http*","order":"event_date.asc,id.asc","limit":"500","offset":str(offset)})
        for row in rows:
            url = row["image_url"]
            try:
                p = urllib.parse.urlsplit(url)
                if p.scheme not in ("http","https") or not p.hostname or p.hostname.lower() in ("images.unsplash.com","source.unsplash.com"):
                    continue
            except ValueError:
                continue
            by_url.setdefault(url, []).append(row)
        if len(rows)<500:
            break
    pending = []
    cached = 0
    verified = 0
    unavailable = 0
    for url, rows in by_url.items():
        record = next((r["image_visual"] for r in rows if fresh(r.get("image_visual"),url)),None)
        if record is None:
            pending.append(url)
        else:
            cached += 1
            for row in rows:
                prior=row.get("image_visual") or {}
                if prior!=record and not fresh(prior,url):
                    cached_record={k:v for k,v in record.items() if k!="publisher"}
                    if prior.get("url")==url and prior.get("publisher"):cached_record["publisher"]=prior["publisher"]
                    db("PATCH", {"id":"eq."+str(row["id"]),"image_url":"eq."+url}, {"image_visual":cached_record})
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for url, record in zip(pending[:MAX_URLS], pool.map(verify,pending[:MAX_URLS])):
            # Exact URL guard prevents assigning stale fingerprints if a feed changes mid-run.
            for row in by_url[url]:
                prior=row.get("image_visual") or {}
                updated=dict(record)
                if prior.get("url")==url and prior.get("publisher") and not record.get("unavailable"):updated["publisher"]=prior["publisher"]
                db("PATCH", {"id":"eq."+str(row["id"]),"image_url":"eq."+url}, {"image_visual":updated})
            if record.get("unavailable"):
                unavailable += 1
            else:
                verified += 1
    print(f"Image verification: {len(by_url)} URLs; {cached} cached; {verified} newly verified; {unavailable} unavailable; {max(0,len(pending)-MAX_URLS)} deferred.")
if __name__=="__main__":
    main()