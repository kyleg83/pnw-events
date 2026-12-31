// scripts/sync-events.mjs
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
const TICKETMASTER_API_KEY = process.env.TICKETMASTER_API_KEY;
const YELP_API_KEY = process.env.YELP_API_KEY;
const SERPAPI_KEY = process.env.SERPAPI_KEY; // Optional: free 250 searches/mo at serpapi.com

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY');
}

// 1. Direct iCal (.ics) calendars — exact dates, times, and locations
const ICAL_FEEDS = [
  // Paste the iCal subscribe URL from https://wcls.libcal.com/calendar/events
  // { id: 'wcls-ical', name: 'WCLS Library Calendar', url: 'https://wcls.libcal.com/ical_subscribe.php?...', town: 'Lynden', area: 'Whatcom County', region: 'US', group: 'Libraries' },
  // You can add any school district or community .ics feed here later using the same format!
];

// 2. RSS Feeds
const RSS_FEEDS = [
  { id: 'bellingham', name: 'City of Bellingham Events', url: 'https://www.bellingham.org/events/feed/', town: 'Bellingham', area: 'Whatcom County', region: 'US', group: 'Cities & Tourism' },
  { id: 'lynden', name: 'Lynden Chamber Events', url: 'https://www.lynden.org/events/feed/', town: 'Lynden', area: 'Whatcom County', region: 'US', group: 'Cities & Tourism' },
  { id: 'lyndencity', name: 'City of Lynden Calendar', url: 'https://www.lyndenwa.org/RSSFeed.aspx?ModID=58&CID=All-0', town: 'Lynden', area: 'Whatcom County', region: 'US', group: 'Cities & Tourism' },
  { id: 'ferndalecity', name: 'City of Ferndale Calendar', url: 'https://www.cityofferndale.org/RSSFeed.aspx?ModID=58&CID=All-0', town: 'Ferndale', area: 'Whatcom County', region: 'US', group: 'Cities & Tourism' },
  { id: 'blaine', name: 'City of Blaine Calendar', url: 'https://www.cityofblaine.com/RSSFeed.aspx?ModID=58&CID=All-0', town: 'Blaine', area: 'Whatcom County', region: 'US', group: 'Cities & Tourism' },
  { id: 'whatcomtalk', name: 'WhatcomTalk Events', url: 'https://www.whatcomtalk.com/category/events/feed/', town: 'Bellingham', area: 'Whatcom County', region: 'US', group: 'Cities & Tourism' },
  { id: 'whatcommuseum', name: 'Whatcom Museum', url: 'https://whatcommuseum.org/feed/', town: 'Bellingham', area: 'Whatcom County', region: 'US', group: 'Cities & Tourism' },
  { id: 'cascadiadaily', name: 'Cascadia Daily News', url: 'https://www.cascadiadaily.com/feed/', town: 'Bellingham', area: 'Whatcom County', region: 'US', group: 'Cities & Tourism' },
  { id: 'whatcomparks', name: 'Whatcom County Parks', url: 'https://www.whatcomcounty.us/RSSFeed.aspx?ModID=58&CID=Parks-Recreation-18', town: 'Bellingham', area: 'Whatcom County', region: 'US', group: 'Parks & Outdoors' },
  { id: 'wastateparks', name: 'WA State Parks', url: 'https://parks.wa.gov/rss.xml', town: 'Bellingham', area: 'Whatcom County', region: 'US', group: 'Parks & Outdoors' },
  { id: 'mtvernon', name: 'City of Mount Vernon Events', url: 'https://www.mountvernonwa.gov/RSSFeed.aspx?ModID=58&CID=All-0', town: 'Mount Vernon', area: 'Skagit County', region: 'US', group: 'Cities & Tourism' },
  { id: 'burlington', name: 'City of Burlington Events', url: 'https://www.burlingtonwa.gov/RSSFeed.aspx?ModID=58&CID=All-0', town: 'Burlington', area: 'Skagit County', region: 'US', group: 'Cities & Tourism' },
  { id: 'anacortes', name: 'City of Anacortes Events', url: 'https://www.anacorteswa.gov/RSSFeed.aspx?ModID=58&CID=All-0', town: 'Anacortes', area: 'Skagit County', region: 'US', group: 'Cities & Tourism' },
  { id: 'visitanacortes', name: 'Visit Anacortes', url: 'https://www.anacortes.org/events/feed/', town: 'Anacortes', area: 'Skagit County', region: 'US', group: 'Cities & Tourism' },
  { id: 'sedrowoolley', name: 'City of Sedro-Woolley', url: 'https://www.ci.sedro-woolley.wa.us/RSSFeed.aspx?ModID=58&CID=All-0', town: 'Sedro-Woolley', area: 'Skagit County', region: 'US', group: 'Cities & Tourism' },
  { id: 'laconner', name: 'Love La Conner', url: 'https://lovelaconner.com/feed/', town: 'La Conner', area: 'Skagit County', region: 'US', group: 'Cities & Tourism' },
  { id: 'skagitparks', name: 'Skagit County Parks & Rec', url: 'https://www.skagitcounty.net/RSSFeed.aspx?ModID=58&CID=All-0', town: 'Mount Vernon', area: 'Skagit County', region: 'US', group: 'Parks & Outdoors' },
  { id: 'abbotsford', name: 'Tourism Abbotsford', url: 'https://tourismabbotsford.ca/feed/', town: 'Abbotsford', area: 'BC (~90 min)', region: 'BC', group: 'Cities & Tourism' },
  { id: 'langley', name: 'Tourism Langley', url: 'https://tourism-langley.ca/feed/', town: 'Langley', area: 'BC (~90 min)', region: 'BC', group: 'Cities & Tourism' },
  { id: 'chilliwack', name: 'Tourism Chilliwack', url: 'https://tourismchilliwack.com/feed/', town: 'Chilliwack', area: 'BC (~90 min)', region: 'BC', group: 'Cities & Tourism' },
  { id: 'whiterock', name: 'City of White Rock', url: 'https://www.whiterockcity.ca/RSSFeed.aspx?ModID=58&CID=All-0', town: 'White Rock', area: 'BC (~90 min)', region: 'BC', group: 'Cities & Tourism' },
  { id: 'mission', name: "What's On! Mission", url: 'https://whatsonmission.ca/feed/', town: 'Mission', area: 'BC (~90 min)', region: 'BC', group: 'Cities & Tourism' },
  { id: 'surrey', name: 'City of Surrey Events', url: 'https://www.surrey.ca/rss', town: 'Surrey', area: 'BC (~90 min)', region: 'BC', group: 'Cities & Tourism' },
  { id: 'granvilleisland', name: 'Granville Island (Vancouver)', url: 'https://granvilleisland.com/feed/', town: 'Vancouver', area: 'BC (~90 min)', region: 'BC', group: 'Cities & Tourism' }
];

const NEWS_BLOCKLIST = /\b(police|arrest|crash|fatal|construction|detour|obituary|budget|council|ordinance|zoning|press release|closure|advisory|crime|news|opinion|editorial|election|vote|ballot|tax|levy|hearing|meeting minutes|agenda)\b/i;

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function stripHtml(str = '') {
  return str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function decodeXml(str = '') {
  return str.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function extractTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? decodeXml(stripHtml(m[1])) : '';
}

function parseIcalDate(val = '') {
  const clean = val.replace(/^[^:]*:/, '').trim();
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
  if (!m) return { date: '', time: 'Check link' };
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  const time = m[4] ? `${m[4]}:${m[5]}` : 'All Day';
  return { date, time };
}

function inferTownFromLocation(loc = '', fallback = 'Lynden') {
  const towns = ['Lynden', 'Bellingham', 'Ferndale', 'Blaine', 'Sumas', 'Everson', 'Deming', 'Nooksack', 'Mount Vernon', 'Burlington', 'Anacortes', 'Sedro-Woolley', 'La Conner', 'Abbotsford', 'Langley', 'Chilliwack', 'White Rock', 'Surrey', 'Mission', 'Vancouver'];
  const hit = towns.find(t => loc.toLowerCase().includes(t.toLowerCase()));
  return hit || fallback;
}

async function fetchIcalEvents() {
  if (!ICAL_FEEDS.length) return [];
  const out = [];
  const today = todayISO();
  for (const feed of ICAL_FEEDS) {
    try {
      const res = await fetch(feed.url, { headers: { 'User-Agent': 'PNWEventsBot/1.0' } });
      if (!res.ok) {
        console.log(`iCal skipped (${feed.id}): HTTP ${res.status}`);
        continue;
      }
      const raw = (await res.text()).replace(/\r?\n[ \t]/g, ''); // unfold long iCal lines
      const blocks = raw.split('BEGIN:VEVENT').slice(1);
      let count = 0;
      for (const block of blocks) {
        const get = key => {
          const m = block.match(new RegExp(`^${key}(?:;[^:]*)?:(.*)$`, 'im'));
          return m ? m[1].replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').trim() : '';
        };
        const title = get('SUMMARY');
        const dt = parseIcalDate(get('DTSTART'));
        if (!title || !dt.date || dt.date < today) continue;
        const location = get('LOCATION');
        const desc = stripHtml(get('DESCRIPTION')).slice(0, 220);
        const url = get('URL') || feed.url;
        const uid = get('UID') || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
        const town = inferTownFromLocation(`${location} ${title}`, feed.town);

        out.push({
          external_id: `ical-${feed.id}-${uid}-${dt.date}`.slice(0, 120),
          title,
          town,
          area: feed.area,
          region: feed.region,
          event_date: dt.date,
          time: dt.time,
          category: feed.group === 'Libraries' ? 'Family' : (feed.group === 'High Schools' ? 'Schools & Colleges' : 'Community'),
          who: /teen/i.test(title) ? 'Teens' : (/storytime|kid|lego|youth/i.test(title) ? 'Family' : 'All Ages'),
          frequency: 'one-time',
          price: 0,
          drive_min: town === 'Lynden' ? 5 : 25,
          match_score: 92,
          source: feed.name,
          source_group: feed.group,
          social_platform: '',
          url: /^https?:\/\//i.test(url) ? url : feed.url,
          image_url: '',
          description: location ? `${location}. ${desc}`.slice(0, 220) : desc
        });
        count++;
        if (count >= 60) break;
      }
      console.log(`iCal ok (${feed.id}): ${count} upcoming events`);
    } catch (err) {
      console.log(`iCal failed (${feed.id}): ${err.message}`);
    }
  }
  return out;
}

async function fetchGoogleEventsViaSerpApi() {
  if (!SERPAPI_KEY) {
    console.log('No SERPAPI_KEY set; skipping Google Events.');
    return [];
  }
  const url = `https://serpapi.com/search.json?engine=google_events&q=${encodeURIComponent('events in Bellingham WA')}&hl=en&gl=us&api_key=${encodeURIComponent(SERPAPI_KEY)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.log(`SerpApi skipped: HTTP ${res.status}`);
      return [];
    }
    const json = await res.json();
    if (json.error) {
      console.log(`SerpApi error: ${json.error}`);
      return [];
    }
    const items = json.events_results || [];
    console.log(`SerpApi ok: ${items.length} Google Events found`);
    return items.map((ev, i) => {
      const addr = (ev.address || []).join(', ');
      const town = inferTownFromLocation(addr, 'Bellingham');
      const slug = (ev.title || `ev-${i}`).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50);
      return {
        external_id: `g-${slug}-${ev.date?.start_date || todayISO()}`.slice(0, 120),
        title: ev.title,
        town,
        area: ['Abbotsford', 'Langley', 'Chilliwack', 'White Rock', 'Surrey', 'Vancouver'].includes(town) ? 'BC (~90 min)' : 'Whatcom County',
        region: ['Abbotsford', 'Langley', 'Chilliwack', 'White Rock', 'Surrey', 'Vancouver'].includes(town) ? 'BC' : 'US',
        event_date: todayISO(),
        time: ev.date?.when || 'Check link',
        category: 'Community',
        who: 'All Ages',
        frequency: 'one-time',
        price: 0,
        drive_min: town === 'Lynden' ? 5 : 25,
        match_score: 90,
        source: 'Google Events',
        source_group: 'Cities & Tourism',
        social_platform: '',
        url: ev.link || 'https://www.google.com/search?q=events+in+bellingham+wa',
        image_url: ev.thumbnail || '',
        description: (ev.description || addr || '').slice(0, 220)
      };
    });
  } catch (err) {
    console.log(`SerpApi failed: ${err.message}`);
    return [];
  }
}

async function fetchRssEvents() {
  const out = [];
  for (const feed of RSS_FEEDS) {
    try {
      const res = await fetch(feed.url, { headers: { 'User-Agent': 'PNWEventsBot/1.0' } });
      if (!res.ok) continue;
      const xml = await res.text();
      const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
      for (const block of items.slice(0, 12)) {
        const title = extractTag(block, 'title');
        const desc = extractTag(block, 'description');
        const link = extractTag(block, 'link') || feed.url;
        const pubDate = extractTag(block, 'pubDate');
        if (!title || NEWS_BLOCKLIST.test(`${title} ${desc}`)) continue;
        let eventDate = todayISO();
        if (pubDate) {
          const parsed = new Date(pubDate);
          if (!isNaN(parsed.getTime())) {
            const iso = parsed.toISOString().slice(0, 10);
            if (iso >= todayISO()) eventDate = iso;
          }
        }
        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50);
        out.push({
          external_id: `rss-${feed.id}-${slug}`,
          title,
          town: feed.town,
          area: feed.area,
          region: feed.region,
          event_date: eventDate,
          time: 'Check link',
          category: feed.group === 'Libraries' ? 'Family' : (feed.group === 'Parks & Outdoors' ? 'Outdoors' : 'Community'),
          who: 'All Ages',
          frequency: 'one-time',
          price: 0,
          drive_min: feed.town === 'Lynden' ? 5 : 25,
          match_score: 85,
          source: feed.name,
          source_group: feed.group,
          social_platform: '',
          url: link,
          image_url: '',
          description: desc.slice(0, 220)
        });
      }
    } catch (err) {
      console.log(`RSS failed (${feed.id}): ${err.message}`);
    }
  }
  return out;
}

async function fetchTicketmasterEvents() {
  if (!TICKETMASTER_API_KEY) { console.log('No TICKETMASTER_API_KEY set; skipping Ticketmaster.'); return []; }
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const url = `https://app.ticketmaster.com/discovery/v2/events.json?apikey=${encodeURIComponent(TICKETMASTER_API_KEY)}&latlong=48.9465,-122.4521&radius=60&unit=miles&size=50&sort=date,asc&startDateTime=${encodeURIComponent(nowIso)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    return (json?._embedded?.events || []).map(ev => {
      const venue = ev._embedded?.venues?.[0];
      const city = venue?.city?.name || 'Bellingham';
      const country = venue?.country?.countryCode === 'CA' ? 'BC' : 'US';
      return {
        external_id: `tm-${ev.id}`,
        title: ev.name,
        town: city,
        area: country === 'BC' ? 'BC (~90 min)' : 'Whatcom County',
        region: country,
        event_date: ev.dates?.start?.localDate || todayISO(),
        time: ev.dates?.start?.localTime ? ev.dates.start.localTime.slice(0, 5) : 'Check link',
        category: 'Music & Arts',
        who: 'All Ages',
        frequency: 'one-time',
        price: 0,
        drive_min: country === 'BC' ? 45 : 25,
        match_score: 90,
        source: 'Ticketmaster',
        source_group: 'Cities & Tourism',
        social_platform: '',
        url: ev.url || 'https://www.ticketmaster.com/',
        image_url: ev.images?.[0]?.url || '',
        description: ev.info || (venue?.name ? `Live at ${venue.name} in ${city}.` : `Live event in ${city}.`)
      };
    });
  } catch { return []; }
}

async function fetchYelpEvents() {
  if (!YELP_API_KEY) { console.log('No YELP_API_KEY set; skipping Yelp.'); return []; }
  const startDate = Math.floor(Date.now() / 1000);
  const url = `https://api.yelp.com/v3/events?latitude=48.9465&longitude=-122.4521&radius=40000&limit=50&start_date=${startDate}`;
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${YELP_API_KEY}` } });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.events || []).map(ev => ({
      external_id: `yelp-${ev.id}`,
      title: ev.name,
      town: ev.location?.city || 'Bellingham',
      area: ev.location?.country === 'CA' ? 'BC (~90 min)' : 'Whatcom County',
      region: ev.location?.country === 'CA' ? 'BC' : 'US',
      event_date: (ev.time_start || '').slice(0, 10) || todayISO(),
      time: ev.time_start ? ev.time_start.slice(11, 16) : 'Check link',
      category: 'Community',
      who: 'All Ages',
      frequency: 'one-time',
      price: ev.is_free ? 0 : (ev.cost || 0),
      drive_min: 25,
      match_score: 85,
      source: 'Yelp Events',
      source_group: 'Cities & Tourism',
      social_platform: '',
      url: ev.event_site_url || 'https://www.yelp.com/events',
      image_url: ev.image_url || '',
      description: (ev.description || '').slice(0, 220)
    }));
  } catch { return []; }
}

async function upsertToSupabase(rows) {
  if (!rows.length) { console.log('No rows to upsert.'); return; }
  const deduped = Array.from(new Map(rows.map(r => [r.external_id, r])).values());
  const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/events?on_conflict=external_id`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_SECRET_KEY,
      'Authorization': `Bearer ${SUPABASE_SECRET_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(deduped)
  });
  if (!res.ok) throw new Error(`Supabase upsert failed: ${res.status} ${await res.text()}`);
  console.log(`Synced ${deduped.length} events to Supabase.`);
}

const [icalEvents, rssEvents, googleEvents, tmEvents, yelpEvents] = await Promise.all([
  fetchIcalEvents(),
  fetchRssEvents(),
  fetchGoogleEventsViaSerpApi(),
  fetchTicketmasterEvents(),
  fetchYelpEvents()
]);
await upsertToSupabase([...icalEvents, ...rssEvents, ...googleEvents, ...tmEvents, ...yelpEvents]);
