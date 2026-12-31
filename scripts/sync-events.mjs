// scripts/sync-events.mjs
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
const TICKETMASTER_API_KEY = process.env.TICKETMASTER_API_KEY;
const YELP_API_KEY = process.env.YELP_API_KEY;
const SERPAPI_KEY = process.env.SERPAPI_KEY;

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY');
}

// 1. All 95 Verified, Non-Empty iCal (.ics) Feeds from PNW_Calendar_Subscriptions.xlsx
const ICAL_FEEDS = [
  { id: 'lynden-christian-school-school-events', name: "Lynden Christian School (School events)", url: "https://www.lyncs.org/events_school.ics", town: "Lynden", area: "Whatcom County", region: "US", group: "High Schools", category: "Schools & Colleges" },
  { id: 'lynden-christian-school-sports', name: "Lynden Christian School (Sports)", url: "https://www.lyncs.org/events_sports.ics", town: "Lynden", area: "Whatcom County", region: "US", group: "High Schools", category: "Sports" },
  { id: 'whatcom-county-library-system', name: "Whatcom County Library System", url: "https://wcls.libcal.com/ical_subscribe.php?src=p&cid=5625", town: "Lynden", area: "Whatcom County", region: "US", group: "Libraries", category: "Family" },
  { id: 'northwest-indian-college', name: "Northwest Indian College", url: "https://www.nwic.edu/?post_type=tribe_events&ical=1&eventDisplay=list", town: "Bellingham", area: "Whatcom County", region: "US", group: "Local Colleges", category: "Schools & Colleges" },
  { id: 'port-of-bellingham-community-events', name: "Port of Bellingham (Community Events)", url: "https://portofbellingham.com/common/modules/iCalendar/iCalendar.aspx?catID=27&feed=calendar", town: "Bellingham", area: "Whatcom County", region: "US", group: "Cities & Tourism", category: "Community" },
  { id: 'port-of-bellingham-main-port-calendar', name: "Port of Bellingham (Main Port Calendar)", url: "https://portofbellingham.com/common/modules/iCalendar/iCalendar.aspx?catID=14&feed=calendar", town: "Bellingham", area: "Whatcom County", region: "US", group: "Cities & Tourism", category: "Community" },
  { id: 'meridian-high-school', name: "Meridian High School", url: "https://www.meridian.wednet.edu/?post_type=tribe_events&ical=1&eventDisplay=list", town: "Bellingham", area: "Whatcom County", region: "US", group: "High Schools", category: "Schools & Colleges" },
  { id: 'bellingham-public-library', name: "Bellingham Public Library", url: "https://bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=20512", town: "Bellingham", area: "Whatcom County", region: "US", group: "Libraries", category: "Family" },
  { id: 'city-of-ferndale-main-calendar', name: "City of Ferndale (Main Calendar)", url: "https://www.cityofferndale.org/common/modules/iCalendar/iCalendar.aspx?catID=14&feed=calendar", town: "Ferndale", area: "Whatcom County", region: "US", group: "Cities & Tourism", category: "Community" },
  { id: 'city-of-ferndale-meetings', name: "City of Ferndale (Meetings)", url: "https://www.cityofferndale.org/common/modules/iCalendar/iCalendar.aspx?catID=44&feed=calendar", town: "Ferndale", area: "Whatcom County", region: "US", group: "Cities & Tourism", category: "Community" },
  { id: 'city-of-sumas', name: "City of Sumas", url: "https://www.cityofsumas.com/?post_type=tribe_events&ical=1&eventDisplay=list", town: "Sumas", area: "Whatcom County", region: "US", group: "Cities & Tourism", category: "Community" },
  { id: 'city-of-mount-vernon', name: "City of Mount Vernon", url: "https://www.mountvernonwa.gov/common/modules/iCalendar/iCalendar.aspx?catID=14&feed=calendar", town: "Mount Vernon", area: "Skagit County", region: "US", group: "Cities & Tourism", category: "Community" },
  { id: 'aspire-academy', name: "Aspire Academy", url: "https://calendar.google.com/calendar/ical/c_l00koi775gd9p4s9vf28n5c1is%40group.calendar.google.com/public/basic.ics", town: "Mount Vernon", area: "Skagit County", region: "US", group: "High Schools", category: "Schools & Colleges" },
  { id: 'mount-vernon-high-school', name: "Mount Vernon High School", url: "https://calendar.google.com/calendar/ical/mvsd320.org_6c81010373929a598dfd45c8c56bdeca%40group.calendar.google.com/public/basic.ics", town: "Mount Vernon", area: "Skagit County", region: "US", group: "High Schools", category: "Schools & Colleges" },
  { id: 'skagit-academy', name: "Skagit Academy", url: "https://calendar.google.com/calendar/ical/mvsd320.org_j6h6mnnkt2grovo3gfd0culr68%40group.calendar.google.com/public/basic.ics", town: "Mount Vernon", area: "Skagit County", region: "US", group: "High Schools", category: "Schools & Colleges" },
  { id: 'anacortes-public-library', name: "Anacortes Public Library", url: "https://www.anacorteswa.gov/common/modules/iCalendar/iCalendar.aspx?catID=32&feed=calendar", town: "Anacortes", area: "Skagit County", region: "US", group: "Libraries", category: "Family" },
  { id: 'abbotsford-senior-secondary', name: "Abbotsford Senior Secondary", url: "https://abbysenior.abbyschools.ca/events/calendar/ical", town: "Abbotsford", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'bakerview-centre-for-learning', name: "Bakerview Centre for Learning", url: "https://bakerview.abbyschools.ca/events/calendar/ical", town: "Abbotsford", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'rick-hansen-secondary', name: "Rick Hansen Secondary", url: "https://rickhansen.abbyschools.ca/events/calendar/ical", town: "Abbotsford", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'robert-bateman-secondary', name: "Robert Bateman Secondary", url: "https://robertbateman.abbyschools.ca/events/calendar/ical", town: "Abbotsford", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'w-j-mouat-secondary', name: "W.J. Mouat Secondary", url: "https://wjmouat.abbyschools.ca/events/calendar/ical", town: "Abbotsford", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'yale-secondary', name: "Yale Secondary", url: "https://yale.abbyschools.ca/events/calendar/ical", town: "Abbotsford", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'fraser-valley-adventist-academy', name: "Fraser Valley Adventist Academy", url: "https://calendar.google.com/calendar/ical/royalsfvaa%40gmail.com/public/basic.ics", town: "Aldergrove", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'unity-christian-school', name: "Unity Christian School", url: "https://calendar.google.com/calendar/ical/unitychristian.ca_869h9eufe78tbeomfpfscfkaao%40group.calendar.google.com/public/basic.ics", town: "Chilliwack", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'chilliwack-secondary', name: "Chilliwack Secondary", url: "https://calendar.google.com/calendar/ical/css%40sd33.org/public/basic.ics", town: "Chilliwack", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'chilliwack-secondary-alt', name: "Chilliwack Secondary (Alt)", url: "https://calendar.google.com/calendar/ical/sd33.org_k9a8nvrb5vr5aarnls11bg19m8%40group.calendar.google.com/public/basic.ics", town: "Chilliwack", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'valley-christian-school', name: "Valley Christian School", url: "https://calendar.google.com/calendar/ical/dp1p4idf71o8llrio3nm1fjrsg%40group.calendar.google.com/public/basic.ics", town: "Mission", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'holy-cross-regional-high-school', name: "Holy Cross Regional High School", url: "https://calendar.google.com/calendar/ical/calendars%40holycross.bc.ca/public/basic.ics", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'clayton-heights-secondary', name: "Clayton Heights Secondary", url: "https://www.surreyschools.ca/clyhts/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'earl-marriott-secondary', name: "Earl Marriott Secondary", url: "https://www.surreyschools.ca/earlmarriott/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'enver-creek-secondary', name: "Enver Creek Secondary", url: "https://www.surreyschools.ca/envercreek/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'fleetwood-park-secondary', name: "Fleetwood Park Secondary", url: "https://www.surreyschools.ca/fltsec/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'fraser-heights-secondary', name: "Fraser Heights Secondary", url: "https://www.surreyschools.ca/fraserheights/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'grandview-heights-secondary', name: "Grandview Heights Secondary", url: "https://www.surreyschools.ca/grandviewheights/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'guildford-park-secondary', name: "Guildford Park Secondary", url: "https://www.surreyschools.ca/guildfordpark/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'johnston-heights-secondary', name: "Johnston Heights Secondary", url: "https://www.surreyschools.ca/johnht/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'kwantlen-park-secondary', name: "Kwantlen Park Secondary", url: "https://www.surreyschools.ca/kwantlenpark/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'l-a-matheson-secondary', name: "L.A. Matheson Secondary", url: "https://www.surreyschools.ca/lamath/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'lord-tweedsmuir-secondary', name: "Lord Tweedsmuir Secondary", url: "https://www.surreyschools.ca/tweeds/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'north-surrey-secondary', name: "North Surrey Secondary", url: "https://www.surreyschools.ca/northsurreysecondary/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'panorama-ridge-secondary', name: "Panorama Ridge Secondary", url: "https://www.surreyschools.ca/panoramaridge/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'princess-margaret-secondary', name: "Princess Margaret Secondary", url: "https://www.surreyschools.ca/pmarga/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'salish-secondary', name: "Salish Secondary", url: "https://www.surreyschools.ca/salish/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'semiahmoo-secondary', name: "Semiahmoo Secondary", url: "https://www.surreyschools.ca/semiahmoo/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'sullivan-heights-secondary', name: "Sullivan Heights Secondary", url: "https://www.surreyschools.ca/sullivanheights/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'tamanawis-secondary', name: "Tamanawis Secondary", url: "https://www.surreyschools.ca/tamanawis/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML", town: "Surrey", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'city-of-white-rock-events-calendar', name: "City of White Rock (Events Calendar)", url: "https://www.whiterockcity.ca/common/modules/iCalendar/iCalendar.aspx?catID=23&feed=calendar", town: "White Rock", area: "BC (~90 min)", region: "BC", group: "Cities & Tourism", category: "Community" },
  { id: 'city-of-white-rock-main-calendar', name: "City of White Rock (Main Calendar)", url: "https://www.whiterockcity.ca/common/modules/iCalendar/iCalendar.aspx?catID=14&feed=calendar", town: "White Rock", area: "BC (~90 min)", region: "BC", group: "Cities & Tourism", category: "Community" },
  { id: 'hugh-boyd-secondary', name: "Hugh Boyd Secondary", url: "https://boyd.sd38.bc.ca/calendar-feed.ics", town: "Richmond", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'hugh-mcroberts-secondary', name: "Hugh McRoberts Secondary", url: "https://mcroberts.sd38.bc.ca/calendar-feed.ics", town: "Richmond", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'matthew-mcnair-secondary', name: "Matthew McNair Secondary", url: "https://mcnair.sd38.bc.ca/calendar-feed.ics", town: "Richmond", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'r-a-mcmath-secondary', name: "R.A. McMath Secondary", url: "https://mcmath.sd38.bc.ca/calendar-feed.ics", town: "Richmond", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'richmond-secondary', name: "Richmond Secondary", url: "https://rhs.sd38.bc.ca/calendar-feed.ics", town: "Richmond", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'robert-cecil-palmer-secondary', name: "Robert Cecil Palmer Secondary", url: "https://palmer.sd38.bc.ca/calendar-feed.ics", town: "Richmond", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'steveston-london-secondary', name: "Steveston-London Secondary", url: "https://slss.sd38.bc.ca/calendar-feed.ics", town: "Richmond", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'bcit', name: "British Columbia Institute of Technology", url: "https://www.bcit.ca/?post_type=tribe_events&ical=1&eventDisplay=list", town: "Burnaby", area: "BC (~90 min)", region: "BC", group: "Local Colleges", category: "Schools & Colleges" },
  { id: 'st-thomas-more-collegiate', name: "St Thomas More Collegiate", url: "https://stthomasmorecollegiate.ca/?post_type=tribe_events&ical=1&eventDisplay=list", town: "Burnaby", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'alpha-secondary', name: "Alpha Secondary", url: "https://calendar.google.com/calendar/ical/alphasecondarycalendar%40gmail.com/public/basic.ics", town: "Burnaby", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'burnaby-north-secondary', name: "Burnaby North Secondary", url: "https://calendar.google.com/calendar/ical/bnscalendar%40gmail.com/public/basic.ics", town: "Burnaby", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'centennial-secondary', name: "Centennial Secondary", url: "https://www.sd43.bc.ca/centennial/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Coquitlam", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'dr-charles-best-secondary', name: "Dr. Charles Best Secondary", url: "https://www.sd43.bc.ca/charlesbest/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Coquitlam", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'gleneagle-secondary', name: "Gleneagle Secondary", url: "https://www.sd43.bc.ca/gleneagle/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Coquitlam", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'inquiry-hub-secondary', name: "Inquiry Hub Secondary", url: "https://www.sd43.bc.ca/inquiryhub/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Coquitlam", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'pinetree-secondary', name: "Pinetree Secondary", url: "https://www.sd43.bc.ca/pinetree/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Coquitlam", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'riverside-secondary', name: "Riverside Secondary", url: "https://www.sd43.bc.ca/riverside/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Port Coquitlam", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'terry-fox-secondary', name: "Terry Fox Secondary", url: "https://www.sd43.bc.ca/terryfox/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Port Coquitlam", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'heritage-woods-secondary', name: "Heritage Woods Secondary", url: "https://www.sd43.bc.ca/heritagewoods/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Port Moody", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'port-moody-secondary', name: "Port Moody Secondary", url: "https://www.sd43.bc.ca/portmoody/_ci/calendar/subscription/AEGs7t1yTHHW7pw49VL57MFSi3hKsXWMGPqVtmoOT2cnukxT", town: "Port Moody", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'ubc-library', name: "UBC Library", url: "https://libcal.library.ubc.ca/ical_subscribe.php?src=p&cid=7544", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "Libraries", category: "Community" },
  { id: 'city-of-vancouver', name: "City of Vancouver", url: "https://www.trumba.com/calendars/city-of-vancouver-events.ics", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "Cities & Tourism", category: "Community" },
  { id: 'little-flower-academy', name: "Little Flower Academy", url: "https://lfabc.myschoolapp.com/podium/feed/iCal.aspx?z=WOPwnSqtFooDcYvb02GuOZEOd00aXFkR%2fQNXTGL%2fezgjumebBhmzi9VO9TeXd%2fZBVJZhryOfNFqtCeG8PN1Y14pzM%2bg5X%2fQFqyjP2gjkl3H1vp1y8TPXXgJCOY5CsGP3", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'st-georges-school', name: "St. George's School", url: "https://stgeorges-bc.myschoolapp.com/podium/feed/iCal.aspx?z=6OYuu4i0wZK8TJ8RtnitxnjZ74VbVTVXMvrph9fgtHne9%2fvc8BbFlFWGNxkNLmk4Hw4YIFK8tA9Gqmm1lFLvGQ%3d%3d", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'stratford-hall', name: "Stratford Hall", url: "https://www.stratfordhall.ca/media/calendar/ical/Calendar?showhistory=true", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'vancouver-christian-school', name: "Vancouver Christian School", url: "https://calendar.google.com/calendar/ical/vancouverchristian.org_4oe9r2eq2ku4pduse3b2rm67mg%40group.calendar.google.com/public/basic.ics", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'west-point-grey-academy', name: "West Point Grey Academy", url: "https://wpga.myschoolapp.com/podium/feed/iCal.aspx?z=7G7GZZpVusiBkbmPyj3tVHlSbq1Qmg0Gguy%2bH93SPh%2bKPMgisB%2fBkBNjQqMzVR7RsKb1XOfJAlKkeg7wghk6iSk1JeqnEZm%2fhBBj6bHq0ZCTk1%2fORlKEc4xCI%2fG8%2fjLp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'britannia-secondary', name: "Britannia Secondary", url: "https://www.vsb.bc.ca/britannia-secondary/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'david-thompson-secondary', name: "David Thompson Secondary", url: "https://www.vsb.bc.ca/david-thompson/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'eric-hamber-secondary', name: "Eric Hamber Secondary", url: "https://www.vsb.bc.ca/eric-hamber/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'gladstone-secondary', name: "Gladstone Secondary", url: "https://www.vsb.bc.ca/gladstone/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'john-oliver-secondary', name: "John Oliver Secondary", url: "https://www.vsb.bc.ca/john-oliver/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'killarney-secondary', name: "Killarney Secondary", url: "https://www.vsb.bc.ca/killarney/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'king-george-secondary', name: "King George Secondary", url: "https://www.vsb.bc.ca/king-george/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'kitsilano-secondary', name: "Kitsilano Secondary", url: "https://www.vsb.bc.ca/kitsilano/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'lord-byng-secondary', name: "Lord Byng Secondary", url: "https://www.vsb.bc.ca/lord-byng/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'magee-secondary', name: "Magee Secondary", url: "https://www.vsb.bc.ca/magee/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'point-grey-secondary', name: "Point Grey Secondary", url: "https://www.vsb.bc.ca/point-grey/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'prince-of-wales-secondary', name: "Prince of Wales Secondary", url: "https://www.vsb.bc.ca/prince-wales/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'sir-charles-tupper-secondary', name: "Sir Charles Tupper Secondary", url: "https://www.vsb.bc.ca/sir-charles-tupper/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'sir-winston-churchill-secondary', name: "Sir Winston Churchill Secondary", url: "https://www.vsb.bc.ca/sir-winston-churchill/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'templeton-secondary', name: "Templeton Secondary", url: "https://www.vsb.bc.ca/templeton/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'university-hill-secondary', name: "University Hill Secondary", url: "https://www.vsb.bc.ca/university-hill/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'vancouver-technical-secondary', name: "Vancouver Technical Secondary", url: "https://www.vsb.bc.ca/vancouver-technical/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'windermere-secondary', name: "Windermere Secondary", url: "https://www.vsb.bc.ca/windermere/_ci/calendar/subscription/863R7Z0Y3xzbdq6GO2GNKL1q0yLp1imLMe01pDGGsXLgk5EcDp", town: "Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" },
  { id: 'city-of-north-vancouver', name: "City of North Vancouver", url: "https://www.trumba.com/calendars/city-of-north-vancouver.ics", town: "North Vancouver", area: "BC (~90 min)", region: "BC", group: "Cities & Tourism", category: "Community" },
  { id: 'lions-gate-christian-academy', name: "Lions Gate Christian Academy", url: "https://calendar.google.com/calendar/ical/c_chlrp5chk0nu51rr3pmiohspq4%40group.calendar.google.com/public/basic.ics", town: "North Vancouver", area: "BC (~90 min)", region: "BC", group: "High Schools", category: "Schools & Colleges" }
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
  const towns = ['Lynden', 'Bellingham', 'Ferndale', 'Blaine', 'Sumas', 'Everson', 'Deming', 'Nooksack', 'Mount Vernon', 'Burlington', 'Anacortes', 'Sedro-Woolley', 'La Conner', 'Abbotsford', 'Aldergrove', 'Langley', 'Chilliwack', 'White Rock', 'Surrey', 'Mission', 'Richmond', 'Burnaby', 'Coquitlam', 'Port Coquitlam', 'Port Moody', 'North Vancouver', 'Vancouver'];
  const hit = towns.find(t => loc.toLowerCase().includes(t.toLowerCase()));
  return hit || fallback;
}

async function fetchOneIcalFeed(feed, today) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(feed.url, { headers: { 'User-Agent': 'PNWEventsBot/1.0' }, signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const raw = (await res.text()).replace(/\r?\n[ \t]/g, '');
    const blocks = raw.split('BEGIN:VEVENT').slice(1);
    const items = [];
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

      items.push({
        external_id: `ical-${feed.id}-${uid}-${dt.date}`.slice(0, 120),
        title,
        town,
        area: feed.area,
        region: feed.region,
        event_date: dt.date,
        time: dt.time,
        category: feed.category || (feed.group === 'Libraries' ? 'Family' : (feed.group === 'High Schools' || feed.group === 'Local Colleges' ? 'Schools & Colleges' : 'Community')),
        who: /teen/i.test(title) ? 'Teens' : (/storytime|kid|lego|youth/i.test(title) ? 'Family' : 'All Ages'),
        frequency: 'one-time',
        price: 0,
        drive_min: town === 'Lynden' ? 5 : 25,
        match_score: 90,
        source: feed.name,
        source_group: feed.group,
        social_platform: '',
        url: /^https?:\/\//i.test(url) ? url : feed.url,
        image_url: '',
        description: location ? `${location}. ${desc}`.slice(0, 220) : desc
      });
      if (items.length >= 25) break; // cap per feed so Supabase stays snappy
    }
    return items;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

async function fetchIcalEvents() {
  const today = todayISO();
  const out = [];
  const BATCH_SIZE = 10;
  for (let i = 0; i < ICAL_FEEDS.length; i += BATCH_SIZE) {
    const batch = ICAL_FEEDS.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map(f => fetchOneIcalFeed(f, today)));
    for (const r of results) out.push(...r);
  }
  console.log(`iCal total: ${out.length} upcoming events from ${ICAL_FEEDS.length} feeds`);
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
  console.log(`RSS total: ${out.length} events`);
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
  const CHUNK = 200;
  for (let i = 0; i < deduped.length; i += CHUNK) {
    const slice = deduped.slice(i, i + CHUNK);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_SECRET_KEY,
        'Authorization': `Bearer ${SUPABASE_SECRET_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(slice)
    });
    if (!res.ok) throw new Error(`Supabase upsert failed: ${res.status} ${await res.text()}`);
  }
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
