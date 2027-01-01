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
 for(const [i,town] of towns.entries()){run('state.filters.city='+JSON.stringify(town));let rows=run('getFilteredEvents()');assert.equal(rows.length,1,agent+': '+town);assert.equal(rows[0].id,'cloud-test-'+i);assert.ok(run('dailyFallback.used'));assert.equal(run('state.minMatch'),100)}
 run('state.watchlist=["cloud-test-0-cancelled"];state.filters.city=towns[0]');assert.ok(run('getAllEvents().some(e=>state.watchlist.includes(e.id))'));assert.ok(!run('getFilteredEvents().some(e=>state.watchlist.includes(e.id))'));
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
