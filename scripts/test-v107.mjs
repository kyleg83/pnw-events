import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {COMMUNITY_SOURCES,parseCommunity,parseDeltaCards} from './community-events.mjs';
import {qualityReason} from './event-quality.mjs';
const today='2026-12-31';
const sources=Object.fromEntries([...COMMUNITY_SOURCES].reverse().map(s=>[s.kind,s]));
const examples=[
 ['schema','<script type="application/ld+json">{"@type":"Event","name":"New Year&#8217;s Eve at 75 West","eventStatus":"https://schema.org/EventScheduled","startDate":"2026-12-31T17:00:00-07:00","location":{"name":"75 West Coast Grill","address":"7571 Westminster Hwy, Richmond, BC"},"url":"https://www.visitrichmondbc.com/calendar-events/new-years-eve-at-75-west-2/"}</script>', 'https://www.tourismrichmond.com/events/','2026-12-31','17:00'],
 ['surrey','<h1>New Years Eve Family Disco</h1><span class="smart-date--date">December 31, 2026</span><span class="smart-date--time">6:30pm - 9:00pm</span><div class="icon-field icon-field--address"><div class="icon-field__item">Clayton Community Centre 7155 187A Street, Surrey BC</div></div>','https://www.surrey.ca/news-events/events/new-years-eve-family-disco','2026-12-31','18:30'],
 ['anacortes','<h1>2027 Anacortes Farmers Market</h1><span itemprop="startDate" content="2027-01-09T17:00:00Z">Saturday Jan 9, 2027</span><div class="gz-event-location"><p>Anacortes Farmers Market 611 R Ave Anacortes WA 98221</p></div>','https://business.anacortes.org/events/details/2027-anacortes-farmers-market-24818','2027-01-09','09:00'],
 ['delta','<h1>Polar Bear Swim</h1><span class="smart-date--date"><time datetime="2027-01-01T11:30:00-07:00">Fri, Jan 1 2027</time></span><div class="field--name-field-location">Centennial Beach</div>','https://www.delta.ca/community-culture/happening-delta/events-calendar/polar-bear-swim','2027-01-01','11:30'],
 ['mission','<h1>Vancouver International Mountain Film Festival</h1><div id="upcoming-dates"><li>Fri, Jan 22 2027, 7pm</li></div><div class="field--name-field-address"><div class="field__label">Address</div><div class="field__item">Clarke Foundation Theatre | 33700 Prentis Ave. Mission BC</div></div>','https://www.mission.ca/community-environment/community-events/vancouver-international-mountain-film-festival-0','2027-01-22','19:00'],
 ['langley','<h1>Polar Ice Plunge</h1><span class="elementor-icon-list-text">January 1, 2027</span><span class="elementor-icon-list-text">Start Time: 8:45 am</span><span class="elementor-icon-list-text">End Time: 10:00 pm</span><span class="elementor-icon-list-text">140-19979 76 Ave, Langley, BC, V2Y 3Y2, CA</span>','https://www.tourism-langley.ca/event/polar-ice-plunge/','2027-01-01','08:45']
];
const imported=examples.map(([kind,html,url,date,time])=>{let s=sources[kind],r=parseCommunity(s,html,url,today);assert.equal(r.length,1,kind);assert.equal(r[0].event_date,date);assert.equal(r[0].time,time);assert.equal(r[0].town,s.town);assert.equal(r[0].external_id,parseCommunity(s,html,url,today)[0].external_id);return r[0]});
assert.equal(new Set(imported.map(r=>r.external_id)).size,6);
const deltaCards='<div class="m-card"><header class="m-card__header"><h2 class="m-card__title"><a href="https://admin.delta.ca/community-culture/happening-delta/city-events/polar-bear-swim">Polar Bear Swim</a></h2></header><p class="m-card__content">January 1, 2027 | Centennial Beach</p></div>';
assert.equal(parseDeltaCards(sources.delta,deltaCards,today)[0].event_date,'2027-01-01');
const rock=COMMUNITY_SOURCES.find(s=>s.id==='anacortes-rockfish'), rockLink='https://anacortesrockfish.com/events/the-lucky-dogs/';
const rockHtml='<article class="mec-event-article"><a href="'+rockLink+'">The Lucky Dogs</a><span class="mec-start-time">6:30 pm</span></article><script type="application/ld+json">'+JSON.stringify({'@type':'Event',name:'The Lucky Dogs',startDate:'2026-12-31',url:rockLink,location:{name:'',address:''}})+'</script>';
assert.equal(parseCommunity(rock,rockHtml,rock.url,today)[0].time,'18:30');
const bad=[
 {title:'Public Safety Committee - CANCELLED',source_group:'Cities & Tourism'},
 {title:'Closing Early at 5pm',source_group:'Libraries'},
 {title:'Library Closes at 3:00',source_group:'Libraries'},
 {title:"New Year's Eve",source_group:'Local Colleges',description:'Statutory holiday – BCIT closed'},
 {title:'Christmas Break - School Closed',source_group:'High Schools'},
 {title:'Massey Theatre',source:'Massey Theatre',url:'https://www.masseytheatre.com/venue/massey-theatre/'}
];
for(const e of bad)assert.ok(qualityReason(e),JSON.stringify(e));
for(const e of [{title:"New Year's Eve Party",source_group:'Cities & Tourism'},{title:'Winter Break Half-Day Camps',source_group:'Cities & Tourism'},{title:'Massey Theatre Presents: A Concert',source:'Massey Theatre'},{title:'Library Book Club',source_group:'Libraries'}])assert.equal(qualityReason(e),'');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=[...html.matchAll(/<script(?:\s[^>]*?)?>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).sort((a,b)=>b.length-a.length)[0];
const elems=new Map(), el=id=>{if(!elems.has(id))elems.set(id,{id,style:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},dataset:{},value:'',innerHTML:'',textContent:'',addEventListener(){},setAttribute(){},removeAttribute(){},querySelector(){return null},querySelectorAll(){return []},insertAdjacentHTML(){},scrollIntoView(){}});return elems.get(id)};
const makeContext=agent=>vm.createContext({document:{getElementById:el,querySelectorAll(){return []},querySelector(){return null},addEventListener(){},body:{style:{}},documentElement:{}},window:{addEventListener(){},location:{hash:'',pathname:'/'},supabase:null,confirm:()=>true},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},URL,URLSearchParams,navigator:{userAgent:agent},setTimeout(){},clearTimeout(){},fetch:async()=>({ok:false}),console});
for(const agent of ['Desktop Chrome','iPhone Safari']){
 const c=makeContext(agent);vm.runInContext(code,c);const run=x=>vm.runInContext(x,c);
 run(`state=getDefaultState();state.filters.when='today';state.minMatch=100;const towns=AREA_GROUPS.flatMap(g=>g.towns);const fixture=(town,idx,extra={})=>({id:'cloud-test-'+idx,title:'Community activity '+idx,town,region:idx<16?'US':'BC',date:todayISO(idx<16?'US':'BC'),time:'15:00',category:'Community',originalCategory:'Community',who:'All Ages',frequency:'one-time',match:90,source:'Test Publisher',sourceGroup:'Cities & Tourism',url:'https://example.org/'+idx,desc:'',...extra});cloudEvents=towns.flatMap((town,idx)=>[fixture(town,idx),fixture(town,idx+'-tomorrow',{region:idx<16?'US':'BC',date:'2099-01-01'}),fixture(town,idx+'-cancelled',{region:idx<16?'US':'BC',title:'Community concert - CANCELLED',date:todayISO(idx<16?'US':'BC')})]);`);
 const towns=run('towns');assert.equal(towns.length,35);assert.equal(new Set(towns).size,35);
 for(const [i,town] of towns.entries()){run('state.filters.search='+JSON.stringify(town));let rows=run('getFilteredEvents()');assert.equal(rows.length,1,agent+': '+town);assert.equal(rows[0].id,'cloud-test-'+i);assert.ok(run('dailyFallback.used'));assert.equal(run('state.minMatch'),100)}
 run('state.watchlist=["cloud-test-0-cancelled"];state.filters.search=towns[0]');assert.ok(run('getAllEvents().some(e=>state.watchlist.includes(e.id))'));assert.ok(!run('getFilteredEvents().some(e=>state.watchlist.includes(e.id))'));
 assert.equal(run('EXPERIENCE_CATALOG.length'),60);
 assert.equal(run('filteredExperiences().length'),0);
 run('state.showPlaces=true');
 assert.equal(run('new Set(EXPERIENCE_CATALOG.map(e=>e.id)).size'),60);
 assert.ok(run('EXPERIENCE_CATALOG.every(e=>!e.date&&e.frequency==="permanent"&&e.url.startsWith("https://"))'));
 for(const town of towns){run('state.filters.search='+JSON.stringify(town));assert.ok(run('filteredExperiences().length')>=1);assert.ok(run('filteredExperiences().every(e=>e.town===selectedTownScope())'));}
 assert.ok(run('getAllEvents().every(e=>!e.id.startsWith("experience-"))'));
 // Map groups reuse the filtered, deduplicated records, never modifying saved IDs.
 run('state.filters.search=towns[0]');
 assert.equal(run('mapDiscoveryData(getFilteredEvents(),filteredExperiences(),"both",true).length'),1);
 assert.equal(run('mapDiscoveryData(getFilteredEvents(),filteredExperiences(),"both",true)[0].events.length'),1);
 assert.equal(run('mapDiscoveryData(getFilteredEvents(),filteredExperiences(),"both",true)[0].places.length'),1);
 assert.equal(run('mapDiscoveryData(getFilteredEvents(),filteredExperiences(),"events",true)[0].places.length'),0);
 assert.equal(run('mapDiscoveryData(getFilteredEvents(),filteredExperiences(),"places",true)[0].events.length'),0);
 assert.equal(run('mapDiscoveryData([...getFilteredEvents(),...getFilteredEvents()],[],"events",true)[0].events.length'),1);
 assert.equal(run('mapDiscoveryData([],EXPERIENCE_CATALOG,"places",false).reduce((s,g)=>s+g.places.length,0)'),3);
 assert.equal(run('mapDiscoveryData([],EXPERIENCE_CATALOG,"places",true).reduce((s,g)=>s+g.places.length,0)'),60);
 assert.ok(run('mapDiscoveryData([],EXPERIENCE_CATALOG,"places",true).every(g=>Array.isArray(g.coord))'));
 assert.equal(run('mapDiscoveryData([],[],"both",true).length'),0);
 assert.equal(run('mapDiscoveryData([{id:"unknown",title:"Unknown",town:"Unknown town"}],[],"events",true)[0].coord'),null);
 assert.ok(run('mapResultRow(getFilteredEvents()[0],false)').includes('data-star-id=') && run('mapResultRow(getFilteredEvents()[0],false)').includes('cloud-test-0'));
 assert.ok(run('mapResultRow(filteredExperiences()[0],true)').includes('data-directions-id=') && run('mapResultRow(filteredExperiences()[0],true)').includes('experience-'));
 assert.ok(!run('mapResultRow(filteredExperiences()[0],true).includes("data-star-id")'));
 console.log('PASS map data: '+agent+'; city/day filters, separate permanent places, guest scope, stable saved IDs, no duplicate rows, unmapped fallback.');

 // v11.3: recommendations use the existing filtered pool and saved aliases, never
 // write preferences, or disclose recommendations to signed-out users.
 run(`state=getDefaultState();state.filters.search=towns[0];state.filters.when='today';cloudEvents=[
 fixture(towns[0],'liked',{title:'Saved concert',category:'Music',originalCategory:'Music'}),
 fixture(towns[0],'same',{title:'Upcoming concert',category:'Music',originalCategory:'Music'}),
 fixture(towns[0],'art',{title:'Art workshop',price:0,category:'Arts & Culture',originalCategory:'Arts & Culture',desc:'Price: Check publisher. Free event parking available.'}),
 fixture(towns[0],'free',{title:'Community fair',price:0,desc:'Free admission.'}),
 fixture(towns[1],'other',{title:'Elsewhere concert',category:'Music'}),
 fixture(towns[0],'future',{date:'2099-01-01'}),
 fixture(towns[0],'cancel',{title:'Concert - CANCELLED'})
 ];state.watchlist=['cloud-test-liked'];state.categorySliders['Music']=100;state.categorySliders['Arts & Culture']=40;
 profileSettings={...normalizeProfile({}),city:towns[0]};currentUser=null;accountReady=false;`);
 assert.equal(run('recommendedEvents(getFilteredEvents()).length'),0);
 run('currentUser={id:"fixture-user"};accountReady=true');
 const before=run('JSON.stringify(state)'), recommendations=run('recommendedEvents(getFilteredEvents())');
 assert.equal(recommendations.length,4);
 assert.equal(recommendations[0].ev.id,'cloud-test-same');
 assert.ok(recommendations[0].reasons.includes('Similar category to saved events'));
 assert.equal(recommendations.at(-1).saved,true);
 assert.ok(recommendations.find(r=>r.ev.id==='cloud-test-free').reasons.includes('Free admission'));
 assert.ok(!recommendations.find(r=>r.ev.id==='cloud-test-art').reasons.includes('Free admission'));
 assert.equal(run('JSON.stringify(state)'),before);
 assert.equal(run('JSON.stringify(recommendedEvents(getFilteredEvents()))'),JSON.stringify(recommendations));
 assert.equal(run('recommendedEvents([...getFilteredEvents(),...getFilteredEvents()]).length'),4);
 assert.ok(run('recommendedEvents(getFilteredEvents()).every(r=>r.ev.town===towns[0]&&r.ev.date===todayISO("US"))'));
 run('renderRecommendations(getFilteredEvents(),document.getElementById("events-container"))');
 assert.ok(el('events-container').innerHTML.includes('Recommended for You'));
 assert.ok(el('events-container').innerHTML.includes('data-directions-id=')&&el('events-container').innerHTML.includes('data-star-id='));
 run('setDiscoveryView("recommended")');
 assert.ok(el('experiences-panel').hidden&&!el('events-container').hidden);
 run('setDiscoveryView("cards")');
 assert.ok(el('experiences-panel').hidden&&!el('events-container').hidden);
 run('state.categorySliders["Music"]=0');
 assert.ok(run('recommendedEvents(getFilteredEvents()).every(r=>r.ev.category!=="Music")'));
 run('currentUser=null;accountReady=false;discoveryView="recommended";renderEvents()');
 assert.equal(run('discoveryView'),'cards');
 assert.ok(!el('events-container').innerHTML.includes('Recommended for You'));
 console.log('PASS v11.3 recommendations: '+agent+'; personalized ranking, filter scope, explicit free admission, saved references, duplicate protection, stable order, account access and Cards restoration.');

 // v11.4: parks default off, search city + words in any order, and no hidden city filter.
 run(`state=getDefaultState();currentUser={id:"test"};accountReady=true;cloudEvents=[
 fixture("Bellingham","b1",{title:"Trivia Night",source:"Stones Throw Brewery",venue:"Stones Throw Brewery"}),
 fixture("Bellingham","b2",{title:"Book Club",venue:"Library"}),
 fixture("Lynden","l1",{title:"Trivia Night",desc:"Visit Bellingham next week"}),
 fixture("North Vancouver","nv",{title:"Trivia Night"}),
 fixture("Vancouver","v",{title:"Trivia Night"})
 ];state.filters.when="today";`);
 assert.equal(run('state.showPlaces'),false);
 assert.equal(run('filteredExperiences().length'),0);
 for(const query of ['Bellingham trivia','trivia in Bellingham','TRIVIA, Bellingham','Bellingham Stones Throw','Stones Throw brewery Bellingham']){
   run('state.filters.search='+JSON.stringify(query));assert.equal(run('getFilteredEvents().map(e=>e.id).join()'),'cloud-test-b1',query);
 }
 run('state.filters.search="trivia North Vancouver"');
 assert.equal(run('getFilteredEvents().map(e=>e.id).join()'),'cloud-test-nv');
 run('state.enabledTowns.Bellingham=false;state.filters.search="Bellingham"');
 assert.equal(run('getFilteredEvents().length'),2);
 run('state.filters.search="trivia"');
 assert.ok(run('getFilteredEvents().every(e=>e.town!=="Bellingham")'));
 assert.equal(run('state.enabledTowns.Bellingham'),false);
 run('state.filters.search="Bellingham";state.showPlaces=true;renderEvents()');
 assert.equal(run('filteredExperiences().length'),5);
 assert.ok(!el('experiences-panel').hidden);
 assert.ok(el('experience-content').innerHTML.includes('data-event-photo=')&&el('experience-content').innerHTML.includes('Photo: Joe Mabel'));
 assert.ok(el('experience-content').innerHTML.includes('data-directions-id='));
 run('state.showPlaces=false;renderEvents()');
 assert.ok(el('experiences-panel').hidden&&el('map-kind-control').hidden);
 assert.equal(run('filteredExperiences().length'),0);
 assert.equal(run('getFilteredEvents().length'),2);
 assert.equal(run('migrateSearchFilters(getDefaultState().filters,{city:"Lynden",search:"trivia"}).search'),'Lynden trivia');
 assert.ok(!run('Object.hasOwn(migrateSearchFilters(getDefaultState().filters,{city:"Lynden"}),"city")'));
 assert.ok(!html.includes('id="filter-city"'));
 assert.ok(run('EXPERIENCE_CATALOG.every(e=>assignEventHeaders([e])[0].headerPhoto?.url.startsWith("https://"))'));
 console.log('PASS v11.4: '+agent+'; opt-in places, photographic headers, city/keyword combinations, specific city scope, saved filter migration, no subscription changes.');
 // v11.5: verified real place photography takes priority; fallback stays honest.
 assert.equal(run('Object.keys(PLACE_PHOTOS).length'),51);
 assert.equal(run('new Set(Object.values(PLACE_PHOTOS).map(p=>photoKey(p.url))).size'),51);
 assert.ok(run('Object.keys(PLACE_PHOTOS).every(id=>EXPERIENCE_CATALOG.some(e=>e.id===id))'));
 assert.ok(run('Object.values(PLACE_PHOTOS).every(p=>p.page.startsWith("https://commons.wikimedia.org/wiki/File:")&&p.licenseUrl.startsWith("https://creativecommons.org/")&&p.artist&&p.title&&p.placeSpecific)'));
 assert.equal(run('assignEventHeaders(EXPERIENCE_CATALOG).filter(e=>e.headerPhoto?.placeSpecific).length'),51);
 assert.ok(run('assignEventHeaders(EXPERIENCE_CATALOG).every(e=>PLACE_PHOTOS[e.id]?e.headerPhoto.url===PLACE_PHOTOS[e.id].url:e.headerPhoto.representativePlace)'));
 assert.ok(run('creditHtml(assignEventHeaders(EXPERIENCE_CATALOG).find(e=>!PLACE_PHOTOS[e.id]).headerPhoto).includes("Representative photo")'));
 assert.ok(run('assignEventHeaders([EXPERIENCE_CATALOG[0]],[PLACE_PHOTOS[EXPERIENCE_CATALOG[0].id]])[0].headerPhoto.representativePlace'));
 console.log('PASS v11.6: '+agent+'; 51 exact-location photos, credited licenses, unique keys, labeled representative fallback and reserved-photo safeguard.');
 assert.ok(run('EXPERIENCE_CATALOG.slice(35).every(e=>PLACE_PHOTOS[e.id]&&AREA_GROUPS.some(g=>g.towns.includes(e.town)))'));
 assert.equal(run('new Set(EXPERIENCE_CATALOG.map(e=>e.url)).size'),60);
 const controls=run('DEFAULT_FEEDS.map(f=>f.name.toLowerCase().trim())');assert.equal(new Set(controls).size,controls.length);
 console.log('PASS 35 communities: '+agent+'; today, fallback, exact city, wrong-date rejection, quality suppression, saved reference and unique provider controls.');
}
const sync=fs.readFileSync(new URL('./sync-events.mjs',import.meta.url),'utf8'),c=vm.createContext({URL,Map,Set,qualityReason});
vm.runInContext(sync.slice(sync.indexOf('function normalizeIdentity'),sync.indexOf('async function existingUpcomingEvents'))+sync.slice(sync.indexOf('function dedupeEvents'),sync.indexOf('function recurringFallbackEvents')),c);
const e=imported[0],old={...e,external_id:'existing-event',_venue:e._venue},newBad={...e,external_id:'invalid',title:'Event - CANCELLED'};
assert.equal(c.dedupeEvents([e,newBad],[old]).length,0);
assert.equal(c.dedupeEvents([e,e],[]).length,1);
assert.equal(c.dedupeEvents([{...old,title:'Event - CANCELLED'}],[old])[0].external_id,old.external_id);
console.log('PASS six source fixtures; quality classification; idempotent existing-ID and duplicate handling.');

// v10.9 fixtures: exact published weekly recurrence, venue and DST-safe date records.
const {parseWeeklyPublisher,markPublishedWeekly}=await import('./recurring-discovery.mjs');
const {parseDiscoveryPage,DISCOVERY_SOURCES}=await import('./regional-discovery.mjs');
const {reportSource,healthSnapshot}=await import('./source-health.mjs');
const recurringHtml='<h1>Trivia at Stones Throw Brewery!</h1><div class="contentblock"><strong>Starts</strong>: December 31, 2026<br><br><div id="divRecDaily"><strong>Occurs</strong>: Every week on Thursday until January 14, 2027 </div><strong>Time</strong>: <span>7 - 9 p.m.</span><br><br><strong>Location: <span id="location1">Stones Throw Brewery</span></strong><br><span id="address11">1009 Larrabee Ave., </span><span id="city1">Bellingham, </span><span id="state1">WA </span></div>';
const testSource={id:'test-trivia',url:'https://www.bellingham.org/eventdetail/31327/trivia-at-stones-throw-brewery',name:'Test source'};
const weekly=parseWeeklyPublisher(testSource,recurringHtml,'2026-12-31');
assert.deepEqual(weekly.map(x=>x.event_date),['2026-12-31','2027-01-07','2027-01-14']);
assert.ok(weekly.every(r=>r.time==='19:00'&&r.frequency==='weekly'));
assert.equal(parseWeeklyPublisher(testSource,recurringHtml,'2027-01-15').length,0);
assert.equal(parseWeeklyPublisher(testSource,recurringHtml.replace('Every week on Thursday','Every week'),today).length,0);
assert.equal(parseWeeklyPublisher(testSource,recurringHtml.replace('7 - 9 p.m.','11 - 1 p.m.'),today).length,0);
const pub=weekly.map(r=>({...r,frequency:'one-time'}));markPublishedWeekly(pub);assert.ok(pub.every(r=>r.frequency==='weekly'));
const canonical={...weekly[0],external_id:'existing-trivia',title:'Trivia Night',_venue:'Stones Throw Brewery, Bellingham'};
assert.equal(c.dedupeEvents([weekly[0]],[canonical]).length,0);
assert.equal(c.dedupeEvents([weekly[0]],[{...canonical,_venue:'Different Brewery, Bellingham'}]).length,1);
const nv=DISCOVERY_SOURCES.find(s=>s.id==='north-van-rec'),nvHtml='<h1>Parent Participation Playtime</h1><div class="views-field views-field-nothing"><span>Date: </span><span>Jan 3, 2027</span></div><div class="views-field views-field-field-pm-location"><span>Location: </span><strong>Ron Andrews Community Recreation Centre</strong></div><table><tr><td class="views-field-field-pm-date-1">January 3</td><td class="views-field-field-pm-date-2">10:30am - 5:30pm</td></tr></table>';
const nvDate=new Date();nvDate.setUTCDate(nvDate.getUTCDate()+3);const mo=new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'}).format(nvDate),long=new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(nvDate),nvFuture=nvHtml.replace('Jan 3, 2027',mo+' '+nvDate.getUTCDate()+', '+nvDate.getUTCFullYear()).replace('January 3',long+' '+nvDate.getUTCDate());
assert.equal(parseDiscoveryPage(nv,nvFuture,nv.seeds[0])[0].time,'10:30');
const templateSource=DISCOVERY_SOURCES.find(s=>s.id==='white-rock-tourism'), dt=nvDate.toISOString().slice(0,10).replace(/-/g,'');
const exportHtml='<a href="https://www.google.com/calendar/event?action=TEMPLATE&amp;dates='+dt+'T100000/'+dt+'T120000&amp;text=Concert&amp;location=Memorial%20Park%2C%20White%20Rock&amp;ctz=America%2FVancouver">Calendar</a>';
assert.equal(parseDiscoveryPage(templateSource,exportHtml,'https://explorewhiterock.com/event/concert/')[0].time,'10:00');
assert.equal(parseDiscoveryPage(templateSource,exportHtml.replace(dt+'T120000','20990101T120000'),'https://explorewhiterock.com/event/concert/').length,0);
reportSource('Test',testSource,weekly);reportSource('Test',{id:'denied',name:'Denied'},[],['HTTP 403']);
assert.equal(healthSnapshot().find(r=>r.id==='denied').status,'access-denied');
console.log('PASS v10.9: 35 separate place records, recurrence expiry, stable dedupe, explicit program dates, exact calendar exports and health status.');

// v11.0 Phase 1: dated venue listings, exact individual cinema showtimes, regional health.
const {EXPANDED_SOURCES,parseExpanded}=await import('./expanded-events.mjs');
const concrete=EXPANDED_SOURCES.find(s=>s.id==='concrete-theatre');
const concreteHtml='<h2>Movie A</h2><h3>Showtimes</h3><p><strong>December 25–27, 2026</strong><br>Friday, December 25 at 5 p.m.<br>Saturday, December 26 at 5 p.m.</p><p><strong>Held over: January 1–3, 2027</strong><br>Friday, January 1 at 5 p.m.<br><strong>Saturday, January 2 at 7:30 p.m. only</strong><br>Sunday, January 3 at 2 p.m.</p><h2>Movie B</h2><h3>January 2027 showtimes</h3><ul><li>Friday, January 22 at 5 p.m.</li><li>Saturday, January 23 at 2 p.m. and 5 p.m.</li><li>Sunday, January 24 at 2 p.m.</li><li>Monday, January 24 at 7 p.m.</li></ul>';
const movies=parseExpanded(concrete,concreteHtml,today);
assert.equal(movies.length,7);
assert.equal(movies.filter(r=>r.event_date==='2027-01-23').length,2);
assert.equal(c.dedupeEvents(movies,[]).length,7);
assert.equal(c.dedupeEvents(movies.map(r=>({...r,external_id:r.external_id+'-repeat'})),movies).length,0);
const mona=EXPANDED_SOURCES.find(s=>s.id==='mona-museum');
const museumHtml='<article class="eventlist-event eventlist-event--upcoming"><h1><a href="/events/workshop" class="eventlist-title-link">Art Workshop</a></h1><time class="event-date" datetime="2027-01-06">Wednesday January 6, 2027</time><time class="event-time-localized-start" datetime="2027-01-06">10:30 AM</time><a href="http://maps.google.com?q=121%201st%20Street%20La%20Conner%2C%20WA" class="eventlist-meta-address-maplink">(map)</a></article>';
assert.equal(parseExpanded(mona,museumHtml,today)[0].town,'La Conner');
assert.equal(parseExpanded(mona,museumHtml.replace('La%20Conner','Seattle'),today).length,0);
assert.equal(parseExpanded(mona,museumHtml.replace('2027-01-06','2026-01-06'),today).length,0);
const ferndale=DISCOVERY_SOURCES.find(s=>s.id==='ferndale-chamber');
assert.equal(ferndale.url,'https://business.ferndalewachamber.com/events/');
assert.equal(ferndale.name,'Ferndale Chamber of Commerce');
assert.ok(COMMUNITY_SOURCES.find(s=>s.id==='mission-city').listingPages[0].includes('clarke-theatre'));
const partial=reportSource('Test',{id:'part',name:'Partial'},movies,['HTTP 503','HTTP 503','TIMEOUT']);
assert.equal(partial.status,'partial');assert.equal(partial.failedRequests,3);assert.equal(partial.errors.length,2);
console.log('PASS v11.0 Phase 1: seven explicitly published movie showtimes, same-day distinct performances, verified museum location, duplicate safety, updated links and partial-source health.');

// v11.2: four theatre sources, published local showtimes, no road-service calls.
const {mbtCards,galleryPerformances,claireSeason,chilliwackPublicRows}=await import('./expanded-events.mjs');
const theatreSource=id=>EXPANDED_SOURCES.find(x=>x.id===id);
const claire=theatreSource('claire-theatre'),mtb=theatreSource('mount-baker-theatre'),g7=theatreSource('gallery7-theatre'),ccc=theatreSource('chilliwack-cultural-centre');
const showSlots='<div class="show_item" data-show-id="42"><h2 class="show_item_title">Test musical</h2><div class="showtimes_item" data-past-date="0" data-on-off="0"><div class="desktop_copy">Saturday, March 13, 2027 2:00 PM</div></div><div class="showtimes_item" data-past-date="0" data-on-off="0"><div class="desktop_copy">Saturday, March 13, 2027 7:00 PM</div></div></div>';
const twoShows=parseExpanded(claire,showSlots,'2027-01-01');
assert.equal(twoShows.length,2);assert.equal(new Set(twoShows.map(e=>e.external_id)).size,2);
assert.equal(c.dedupeEvents([...twoShows,...twoShows],[]).length,2);
assert.equal(c.dedupeEvents(twoShows,twoShows).length,2);
assert.equal(claireSeason(claire,'<h4>On Stage in Season 2026-2027</h4><h2>Feb 25 - Mar 14</h2><p><em>Willy Wonka Jr.</em></p>','2027-01-01')[0].event_date,'2027-02-25');
const mbtHtml='<a class="c-col-card__link" href="/events-tickets/test-play/"><span>Test Play</span></a><p class="c-col-card__time">January 13 &ndash; 14, 2027</p>';
assert.equal(mbtCards(mtb,mbtHtml,'2027-01-01')[0].event_date,'2027-01-13');
const mbtExact='<span class="c-masthead__time">Wednesday, January 13, 2027 - 7:00 PM – Thursday, January 14, 2027 - 7:00 PM</span><h1 class="c-masthead__title">Test Play</h1>';
assert.equal(parseExpanded(mtb,mbtExact,'2027-01-01').length,2);
const g7Performances='<section><h1>Test Play</h1><p>Mar 12 - 27, 2027</p><p>Abbotsford Arts Centre</p></section><script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:{performanceData:{show:{performances:[{start:'2027-03-13T03:30:00.000Z'},{start:'2027-03-13T22:00:00.000Z'},{start:'2027-03-14T03:30:00.000Z'}]}}}}})+'</script>';
assert.deepEqual(galleryPerformances(g7,g7Performances,g7.url,'2027-01-01').map(e=>[e.event_date,e.time]),[['2027-03-12','7:30 PM'],['2027-03-13','2:00 PM'],['2027-03-13','7:30 PM']]);
const catalogue=[{id:'1',name:'Test Play',attribute_WebsiteLocation:'Whats On'},{id:'2',name:'Private class',attribute_WebsiteLocation:'Art Classes'}];
const instances=[{event:{id:'1'},start:'2027-01-14T19:00:00',startUtc:'2027-01-15T03:00:00',isOnSale:true},{event:{id:'1'},start:'2027-01-15T19:00:00',cancelled:true,isOnSale:true},{event:{id:'2'},start:'2027-01-15T19:00:00',isOnSale:true}];
assert.deepEqual(chilliwackPublicRows(ccc,catalogue,instances,'2027-01-01').map(e=>[e.event_date,e.time]),[['2027-01-14','7:00 PM']]);
const ui112=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
assert.ok(!/check road time|Geoapify|data-road-id|functions\.invoke\(['"]drive-time/i.test(ui112));
assert.ok(ui112.includes('function directionsUrl')&&ui112.includes('function driveEstimate')&&ui112.includes('expanded-claire-theatre'));
console.log('PASS v11.2: theater schedules, separate matinee/evening times, cancelled and non-public event exclusion, Pacific local times, unchanged duplicate safeguards and directions; removed road-time calls.');
