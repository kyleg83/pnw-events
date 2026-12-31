"""Verify public event photos after synchronization. No event or image URL is deleted."""
import concurrent.futures
import datetime as dt
import io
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
            if any(r.get("image_visual") != record for r in rows):
                db("PATCH", {"image_url":"eq."+url,"event_date":"gte."+earliest}, {"image_visual":record})
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for url, record in zip(pending[:MAX_URLS], pool.map(verify,pending[:MAX_URLS])):
            # Exact URL guard prevents assigning stale fingerprints if a feed changes mid-run.
            db("PATCH", {"image_url":"eq."+url,"event_date":"gte."+earliest}, {"image_visual":record})
            if record.get("unavailable"):
                unavailable += 1
            else:
                verified += 1
    print(f"Image verification: {len(by_url)} URLs; {cached} cached; {verified} newly verified; {unavailable} unavailable; {max(0,len(pending)-MAX_URLS)} deferred.")
if __name__=="__main__":
    main()
