import {eventOfficialUrl,eventLinkKind} from '../event-policy.mjs';
// scripts/sync-events.mjs
import { createHash } from "node:crypto";
import { fetchExpandedEvents } from "./expanded-events.mjs";
import { fetchCommunityEvents } from "./community-events.mjs";
import { fetchDiscoveryEvents } from "./regional-discovery.mjs";
import {fetchRecurringDiscovery,markPublishedWeekly} from './recurring-discovery.mjs';
import {reportSource,writeHealthSummary} from './source-health.mjs';
import { qualityReason } from "./event-quality.mjs";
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


// Expanded regional registry — verified feeds and explicit fallbacks.
const ADDITIONAL_ICAL_FEEDS = [
  {"id":"v2-61356d94c4303fdb","name":"Lynden Christian School (All school and sports)","url":"https://www.lyncs.org/events.ics","town":"Lynden","cities":["Lynden"],"area":"Whatcom County","region":"US","group":"High Schools","category":"Schools & Colleges","scope":"Mixed grades; filter to secondary events","newFeed":true,"school":true,"mixedGrades":true,"regionWide":false,"enabled":false},
  {"id":"v2-2e338b8f77d19d87","name":"City of Ferndale","url":"https://www.cityofferndale.org/common/modules/iCalendar/iCalendar.aspx?catID=45&feed=calendar","town":"Ferndale","cities":["Ferndale"],"area":"Whatcom County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Organization-wide","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-2491a465feb8a518","name":"City of Blaine (Arts Commission)","url":"https://www.ci.blaine.wa.us/common/modules/iCalendar/iCalendar.aspx?catID=78&feed=calendar","town":"Blaine","cities":["Blaine"],"area":"Whatcom County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Organization-wide","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-532f7d1f52800dc0","name":"City of Blaine (Main City Calendar)","url":"https://www.ci.blaine.wa.us/common/modules/iCalendar/iCalendar.aspx?catID=14&feed=calendar","town":"Blaine","cities":["Blaine"],"area":"Whatcom County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Organization-wide","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-4efc416142eed51f","name":"City of Blaine (Special Events)","url":"https://www.ci.blaine.wa.us/common/modules/iCalendar/iCalendar.aspx?catID=18&feed=calendar","town":"Blaine","cities":["Blaine"],"area":"Whatcom County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Organization-wide","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-212bd6d0d67de8af","name":"City of Blaine (Volunteer Events)","url":"https://www.ci.blaine.wa.us/common/modules/iCalendar/iCalendar.aspx?catID=73&feed=calendar","town":"Blaine","cities":["Blaine"],"area":"Whatcom County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Organization-wide","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-34aaa98460699509","name":"City of Mount Vernon (Arts Commission Calendar)","url":"https://www.mountvernonwa.gov/common/modules/iCalendar/iCalendar.aspx?catID=37&feed=calendar","town":"Mount Vernon","cities":["Mount Vernon"],"area":"Skagit County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Organization-wide","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-c057ca6789912b4e","name":"City of Mount Vernon (Community Events)","url":"https://www.mountvernonwa.gov/common/modules/iCalendar/iCalendar.aspx?catID=30&feed=calendar","town":"Mount Vernon","cities":["Mount Vernon"],"area":"Skagit County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Organization-wide","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-bbc5f1d530e7ab15","name":"Elgin Park Secondary","url":"https://www.surreyschools.ca/elginpark/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML","town":"Surrey","cities":["Surrey"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Secondary school calendar","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-dee8dae6459d10fc","name":"Queen Elizabeth Secondary","url":"https://www.surreyschools.ca/queene/_ci/calendar/subscription/JEOlaWXEbjNOKsbEwzj2D4ptUJEClCYYb76fCKWxa0J0IaPMKMN3AMf8wdjuCmYw5rQTOp0gtTfc0HGSbpihImAQ3c2IHvIk5DJAhtb8HNZxQeOJO674v3sfJML","town":"Surrey","cities":["Surrey"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Secondary school calendar","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-6f4c240cc66d6b9f","name":"City of North Vancouver","url":"https://www.trumba.com/calendars/city-of-north-vancouver-community-events.ics","town":"North Vancouver","cities":["North Vancouver"],"area":"BC (~90 min)","region":"BC","group":"Cities & Tourism","category":"Community","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-4fdd5f0b61bb5d0d","name":"Town of Concrete (Embedded public Google calendar)","url":"https://calendar.google.com/calendar/ical/townofconcrete%40gmail.com/public/basic.ics","town":"Concrete","cities":["Concrete"],"area":"Skagit County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-228ca9146cbb6524","name":"Bellingham Public Library","url":"https://bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=20514","town":"Bellingham","cities":["Bellingham"],"area":"Whatcom County","region":"US","group":"Libraries","category":"Family","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-5e4927edb093ed41","name":"A.R. MacNeill Secondary (Subscribe to our calendar)","url":"https://macneill.sd38.bc.ca/calendar-feed.ics","town":"Richmond","cities":["Richmond"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Review event audience and location","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-d0262c1491d502a1","name":"City of Mount Vernon (Mayor)","url":"https://www.mountvernonwa.gov/common/modules/iCalendar/iCalendar.aspx?catID=29&feed=calendar","town":"Mount Vernon","cities":["Mount Vernon"],"area":"Skagit County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-cdb450043edf5f5a","name":"City of Ferndale (Parks & Rec)","url":"https://www.cityofferndale.org/common/modules/iCalendar/iCalendar.aspx?catID=29&feed=calendar","town":"Ferndale","cities":["Ferndale"],"area":"Whatcom County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-053e21b648a9394d","name":"City of Mount Vernon (Parks & Recreation)","url":"https://www.mountvernonwa.gov/common/modules/iCalendar/iCalendar.aspx?catID=32&feed=calendar","town":"Mount Vernon","cities":["Mount Vernon"],"area":"Skagit County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-b15c2ba0d98bf6fc","name":"City of Coquitlam (City Calendar)","url":"https://coquitlam.ca/common/modules/iCalendar/iCalendar.aspx?catID=22&feed=calendar","town":"Coquitlam","cities":["Coquitlam"],"area":"BC (~90 min)","region":"BC","group":"Cities & Tourism","category":"Community","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-9e6b70187be4a2fb","name":"St. Thomas Aquinas Regional Secondary (Embedded public Google calendar)","url":"https://calendar.google.com/calendar/ical/aquinas.org_evf6ici49sc391fg1rln063kc4%40group.calendar.google.com/public/basic.ics","town":"North Vancouver","cities":["North Vancouver"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Mixed grades or calendar scope unconfirmed","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-232cacfc89f921d1","name":"Mount Cheam Christian School (Embedded public Google calendar)","url":"https://calendar.google.com/calendar/ical/websitemccs%40gmail.com/public/basic.ics","town":"Chilliwack","cities":["Chilliwack"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Mixed grades or calendar scope unconfirmed","newFeed":true,"school":true,"mixedGrades":true,"regionWide":false,"enabled":true},
  {"id":"v2-fc8e72d38e726516","name":"Sardis Secondary (Embedded public Google calendar)","url":"https://calendar.google.com/calendar/ical/sss%40sd33.org/public/basic.ics","town":"Chilliwack","cities":["Chilliwack"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Review event audience and location","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-9031ea3e14fc83e6","name":"St. Thomas Aquinas Regional Secondary (Embedded public Google calendar)","url":"https://calendar.google.com/calendar/ical/aquinas.org_ncutv69qpqse86kna14dr5jma0%40group.calendar.google.com/public/basic.ics","town":"North Vancouver","cities":["North Vancouver"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Mixed grades or calendar scope unconfirmed","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-ced44dbdf2ea8e89","name":"St. Thomas Aquinas Regional Secondary (Embedded public Google calendar)","url":"https://calendar.google.com/calendar/ical/aquinas.org_ipthd6psdcb2mlfgukcqjuqd9o%40group.calendar.google.com/public/basic.ics","town":"North Vancouver","cities":["North Vancouver"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Mixed grades or calendar scope unconfirmed","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-0abf6862c5908baf","name":"Town of La Conner","url":"https://www.townoflaconner.org/common/modules/iCalendar/iCalendar.aspx?catID=22&feed=calendar","town":"La Conner","cities":["La Conner"],"area":"Skagit County","region":"US","group":"Cities & Tourism","category":"Community","scope":"Public community events","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-cf701ba3fd3edbce","name":"Samuel Robertson Technical Secondary","url":"https://secondary.sd42.ca/srt/events/list/?ical=1","town":"Maple Ridge","cities":["Maple Ridge"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"School calendar; exclude closures, block rotations and internal meetings","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-9ce9ad4f62e8c5d6","name":"Garibaldi Secondary","url":"https://secondary.sd42.ca/gss/events/list/?ical=1","town":"Maple Ridge","cities":["Maple Ridge"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"School calendar; exclude closures, block rotations and internal meetings","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-a239041adb8c4745","name":"Maple Ridge Secondary","url":"https://secondary.sd42.ca/mrss/events/list/?ical=1","town":"Maple Ridge","cities":["Maple Ridge"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"School calendar; exclude closures, block rotations and internal meetings","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-04d1444322e2638e","name":"Pitt Meadows Secondary","url":"https://secondary.sd42.ca/pmss/events/list/?ical=1","town":"Pitt Meadows","cities":["Pitt Meadows"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"School calendar; exclude closures, block rotations and internal meetings","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-d75ac97f12204e13","name":"School District 42","url":"https://www.sd42.ca/upcoming-events/list/?ical=1","town":"Maple Ridge","cities":["Maple Ridge","Pitt Meadows"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"District-wide, mixed grades","newFeed":true,"school":true,"mixedGrades":true,"regionWide":false,"enabled":true},
  {"id":"v2-87506dc4babbba9e","name":"West Vancouver Memorial Library","url":"https://westvanlibrary.libcal.com/ical_subscribe.php?src=p&cid=8718","town":"West Vancouver","cities":["West Vancouver"],"area":"BC (~90 min)","region":"BC","group":"Libraries","category":"Family","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-b213b5052edc0eea","name":"West Vancouver Memorial Library","url":"https://westvanlibrary.libcal.com/ical_subscribe.php?src=p&cid=8716","town":"West Vancouver","cities":["West Vancouver"],"area":"BC (~90 min)","region":"BC","group":"Libraries","category":"Family","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-b1710f668fc0eab7","name":"West Vancouver Memorial Library","url":"https://westvanlibrary.libcal.com/ical_subscribe.php?src=p&cid=8055","town":"West Vancouver","cities":["West Vancouver"],"area":"BC (~90 min)","region":"BC","group":"Libraries","category":"Family","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-023186a2046c76d6","name":"West Vancouver Memorial Library","url":"https://westvanlibrary.libcal.com/ical_subscribe.php?src=p&cid=8704","town":"West Vancouver","cities":["West Vancouver"],"area":"BC (~90 min)","region":"BC","group":"Libraries","category":"Family","scope":"Review event audience and location","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":false},
  {"id":"v2-5d67876a8fc641b8","name":"Brookswood Secondary","url":"https://www.sd35.bc.ca/bss/_ci/calendar/subscription/ELRXhtxke0TDe6AHZWms8ditsT1Lvq","town":"Langley","cities":["Langley"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Review event audience and location","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-0afb40789e2b6725","name":"Langley Secondary","url":"https://www.sd35.bc.ca/lss/_ci/calendar/subscription/ELRXhtxke0TDe6AHZWms8ditsT1Lvq","town":"Langley","cities":["Langley"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Review event audience and location","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-b583ba4014ea99ab","name":"Langley Fundamental Middle and Secondary","url":"https://www.sd35.bc.ca/lfmss/_ci/calendar/subscription/ELRXhtxke0TDe6AHZWms8ditsT1Lvq","town":"Langley","cities":["Langley"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Mixed grades; filter to secondary","newFeed":true,"school":true,"mixedGrades":true,"regionWide":false,"enabled":true},
  {"id":"v2-16705f6ee64ef740","name":"Vanguard Secondary","url":"https://www.sd35.bc.ca/vanguard/_ci/calendar/subscription/ELRXhtxke0TDe6AHZWms8ditsT1Lvq","town":"Langley","cities":["Langley"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Review event audience and location","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-068be8cfd2542ea7","name":"Walnut Grove Secondary","url":"https://www.sd35.bc.ca/wgss/_ci/calendar/subscription/ELRXhtxke0TDe6AHZWms8ditsT1Lvq","town":"Langley","cities":["Langley"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"Review event audience and location","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-dc7bc635aaa338e8","name":"Whatcom County Parks & Recreation (Parks and recreation)","url":"https://wa-whatcomcounty.civicplus.com/common/modules/iCalendar/iCalendar.aspx?catID=27&feed=calendar","town":"Lynden","cities":["Lynden","Bellingham","Ferndale","Blaine","Everson","Nooksack","Sumas","Deming"],"area":"Whatcom County","region":"US","group":"Parks & Outdoors","category":"Outdoors","scope":"County-wide; derive city from venue","newFeed":true,"school":false,"mixedGrades":false,"regionWide":true,"enabled":true},
  {"id":"v2-09668d7f72a49fe2","name":"Burlington Public Library","url":"https://burlington.librarycalendar.com/events/feed/ical","town":"Burlington","cities":["Burlington"],"area":"Skagit County","region":"US","group":"Libraries","category":"Family","scope":"Public library programs","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-67d642883ed9b2a5","name":"Central Skagit Library","url":"https://centralskagit.librarycalendar.com/events/feed/ical","town":"Sedro-Woolley","cities":["Sedro-Woolley","Hamilton","Lyman"],"area":"Skagit County","region":"US","group":"Libraries","category":"Family","scope":"Venue is Sedro-Woolley; Hamilton and Lyman are service-area coverage, not venue cities","newFeed":true,"school":false,"mixedGrades":false,"regionWide":false,"enabled":true},
  {"id":"v2-ad455f3afd9a22a7","name":"Langley Christian School","url":"https://calendar.google.com/calendar/ical/langleychristian.com_u8cisqb0jg1ugfbnvrjd8g2800%40group.calendar.google.com/public/basic.ics","town":"Langley","cities":["Langley"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"K–12 school; filter for secondary audience","newFeed":true,"school":true,"mixedGrades":true,"regionWide":false,"enabled":true},
  {"id":"v2-fcf70bb485cc93d9","name":"West Vancouver Secondary (Student calendar)","url":"https://calendar.google.com/calendar/ical/c_38311e810c05d6d64763d70ae406874b24f3fe111941aade63a4b502b865c1bb%40group.calendar.google.com/public/basic.ics","town":"West Vancouver","cities":["West Vancouver"],"area":"BC (~90 min)","region":"BC","group":"High Schools","category":"Schools & Colleges","scope":"School events plus block rotation; filter internal schedules","newFeed":true,"school":true,"mixedGrades":false,"regionWide":false,"enabled":true}
];
const REGIONAL_SOURCES = [
  {"id":"wild-whatcom","name":"Wild Whatcom","url":"https://www.wildwhatcom.org/events?format=json","website":"https://www.wildwhatcom.org/events-calendar","rss_url":"https://www.wildwhatcom.org/events?format=rss","type":"squarespace_events","cities":["Lynden","Bellingham","Ferndale","Blaine","Everson","Nooksack","Sumas","Deming"],"region":"Whatcom County","country":"US","category":"Outdoors","event_count":124,"enabled":true,"notes":"Structured upcoming event data with startDate/endDate; RSS also validated, but use JSON for dates. Derive city from venue.","verified_at":"2026-12-30","status":"Verified structured event source","http_status":200,"timezone":"America/Los_Angeles"},
  {"id":"stones-throw","name":"Stones Throw Brewery","url":"https://www.stonesthrowbrewery.com/st-events?format=json","website":"https://www.stonesthrowbrewery.com/st-events","rss_url":"https://www.stonesthrowbrewery.com/st-events?format=rss","type":"squarespace_events","cities":["Bellingham"],"region":"Whatcom County","country":"US","category":"Nightlife","event_count":113,"enabled":true,"notes":"Prefer JSON to RSS publication timestamps; recurring fallback disabled to avoid duplicates.","verified_at":"2026-12-30","status":"Verified structured event source","http_status":200,"timezone":"America/Los_Angeles"},
  {"id":"la-conner-library","name":"La Conner Swinomish Library","url":"https://www.laconnerswinomishlibrary.org/events-1-1?format=json","website":"https://www.laconnerswinomishlibrary.org/events-1-1","rss_url":"https://www.laconnerswinomishlibrary.org/events-1-1?format=rss","type":"squarespace_events","cities":["La Conner"],"region":"Skagit County","country":"US","category":"Library","event_count":7,"enabled":true,"notes":"Structured upcoming event data; use La Conner as venue city if address is blank.","verified_at":"2026-12-30","status":"Verified structured event source","http_status":200,"timezone":"America/Los_Angeles"},
  {"id":"go-abbotsford","name":"Go! Abbotsford","url":"https://goabbotsford.ca/event-directory/","website":"https://goabbotsford.ca/event-directory/","type":"google_calendar_template_html","cities":["Abbotsford"],"region":"British Columbia","country":"CA","category":"Community","event_count":38,"enabled":true,"notes":"HTML has Google Calendar template links with UTC event dates and locations. Extract links, do not mistake one-event ICS export for subscription. Only events rendered in the current page. 43 Google template links resolved to 38 unique parsed events.","verified_at":"2026-12-30","status":"Verified structured event source","http_status":200,"timezone":"America/Vancouver"},
  {"id":"skagit-fairgrounds","name":"Skagit County Fairgrounds","url":"https://www.skagitcountywa.gov/living-in-skagit/recreation-and-events/fairgrounds/","website":"https://www.skagitcountywa.gov/living-in-skagit/recreation-and-events/fairgrounds/","cities":["Mount Vernon"],"region":"Skagit County","country":"US","category":"Community","type":"fairgrounds_table","enabled":true,"status":"HTML listing verified","notes":"Public annual tables list year and dates; exclude private/pre-registered table. Adapter required.","adapter":"fairgrounds_table"},
  {"id":"tourism-chilliwack","name":"Tourism Chilliwack","url":"https://tourismchilliwack.com/events/","website":"https://tourismchilliwack.com/events/","cities":["Chilliwack"],"region":"British Columbia","country":"CA","category":"Tourism","type":"tourism_event_cards","enabled":true,"status":"HTML listing verified","notes":"Actual event detail links; custom adapter or Google Events. No verified RSS/iCal.","adapter":"tourism_event_cards"}
];
const HTML_EVENT_SOURCES = [
  {"id":"visit-skagit","name":"Visit Skagit Valley","url":"https://www.visitskagitvalley.com/events/","website":"https://www.visitskagitvalley.com/events/","cities":["Mount Vernon","Burlington","Anacortes","Sedro-Woolley","La Conner","Concrete","Hamilton","Lyman"],"region":"Skagit County","country":"US","category":"Tourism","type":"html_or_manual","enabled":false,"status":"Publisher event listing confirmed; automated GET blocked (403)","notes":"County-wide listings; existing search hook is fallback; filter event date and city. No verified live feed."},
  {"id":"skagit-fairgrounds","name":"Skagit County Fairgrounds","url":"https://www.skagitcountywa.gov/living-in-skagit/recreation-and-events/fairgrounds/","website":"https://www.skagitcountywa.gov/living-in-skagit/recreation-and-events/fairgrounds/","cities":["Mount Vernon"],"region":"Skagit County","country":"US","category":"Community","type":"html_or_manual","enabled":false,"status":"HTML listing verified","notes":"Public annual tables list year and dates; exclude private/pre-registered table. Adapter required.","adapter":"fairgrounds_table"},
  {"id":"tourism-chilliwack","name":"Tourism Chilliwack","url":"https://tourismchilliwack.com/events/","website":"https://tourismchilliwack.com/events/","cities":["Chilliwack"],"region":"British Columbia","country":"CA","category":"Tourism","type":"html_or_manual","enabled":false,"status":"HTML listing verified","notes":"Actual event detail links; custom adapter or Google Events. No verified RSS/iCal.","adapter":"tourism_event_cards"},
  {"id":"chilliwack-city","name":"City of Chilliwack events","url":"https://www.chilliwack.com/main/page.cfm?id=9","website":"https://www.chilliwack.com/main/page.cfm?id=9","cities":["Chilliwack"],"region":"British Columbia","country":"CA","category":"Community","type":"html_or_manual","enabled":false,"status":"Publisher listing confirmed","notes":"Month-specific public events; adapter required."},
  {"id":"chilliwack-leisure","name":"Chilliwack Leisure Guide","url":"https://www.chilliwack.com/main/page.cfm?id=3305","website":"https://www.chilliwack.com/main/page.cfm?id=3305","cities":["Chilliwack"],"region":"British Columbia","country":"CA","category":"Recreation","type":"html_or_manual","enabled":false,"status":"Official guide confirmed","notes":"Seasonal PDF; not a live subscription. Manual review, avoid treating program enrollment as event occurrence."},
  {"id":"delta-city","name":"City of Delta","url":"https://www.delta.ca/community-culture/happening-delta/events-calendar","website":"https://www.delta.ca/community-culture/happening-delta/events-calendar","cities":["Delta"],"region":"British Columbia","country":"CA","category":"Community","type":"html_or_manual","enabled":false,"status":"HTML listing verified","notes":"No verified iCal; requires site-specific parser."},
  {"id":"new-west-city","name":"City of New Westminster","url":"https://www.newwestcity.ca/community-culture/event-calendar","website":"https://www.newwestcity.ca/community-culture/event-calendar","cities":["New Westminster"],"region":"British Columbia","country":"CA","category":"Community","type":"html_or_manual","enabled":false,"status":"HTML listing verified","notes":"No verified iCal; custom adapter."},
  {"id":"fvrl","name":"Fraser Valley Regional Library","url":"https://www.fvrl.bc.ca/events","website":"https://www.fvrl.bc.ca/events","cities":["Abbotsford","Aldergrove","Langley","Chilliwack","Mission","White Rock","Delta","Port Coquitlam","Maple Ridge","Pitt Meadows"],"region":"British Columbia","country":"CA","category":"Library","type":"html_or_manual","enabled":false,"status":"HTML listing verified","notes":"Location filters and event detail links; no verified subscription, branch resolved from listing."},
  {"id":"new-west-library","name":"New Westminster Public Library","url":"https://www.nwpl.ca/programs-and-events/events-calendar/","website":"https://www.nwpl.ca/programs-and-events/events-calendar/","cities":["New Westminster"],"region":"British Columbia","country":"CA","category":"Library","type":"html_or_manual","enabled":false,"status":"Calendar page checked","notes":"No live endpoint verified."},
  {"id":"new-west-high","name":"New Westminster Secondary School","url":"https://newwestschools.ca/nwss/about-us/calendar/","website":"https://newwestschools.ca/nwss/about-us/calendar/","cities":["New Westminster"],"region":"British Columbia","country":"CA","category":"School","type":"html_or_manual","enabled":false,"status":"PDF calendar linked on school page","notes":"No live feed verified."},
  {"id":"swhs","name":"Sedro-Woolley High School","url":"https://www.swsd.k12.wa.us/o/swhs/events","website":"https://www.swsd.k12.wa.us/o/swhs/events","cities":["Sedro-Woolley","Hamilton","Lyman"],"region":"Skagit County","country":"US","category":"School","type":"html_or_manual","enabled":false,"status":"Publisher listing confirmed","notes":"Mixed district calendar including other grades; select high school only. Download button not established as continuous subscription."},
  {"id":"behs","name":"Burlington-Edison High School","url":"https://www.be.wednet.edu/o/behs/events","website":"https://www.be.wednet.edu/o/behs/events","cities":["Burlington"],"region":"Skagit County","country":"US","category":"School","type":"html_or_manual","enabled":false,"status":"Publisher listing confirmed","notes":"Download button not established as live subscription."},
  {"id":"upper-skagit-library","name":"Upper Skagit Library","url":"https://upperskagitlibrary.org/monthly-program-calendar/","website":"https://upperskagitlibrary.org/monthly-program-calendar/","cities":["Concrete","Hamilton","Lyman"],"region":"Skagit County","country":"US","category":"Library","type":"html_or_manual","enabled":false,"status":"Publisher calendar page confirmed","notes":"Program calendar, not a verified feed. Venue in Concrete."},
  {"id":"hamilton-town","name":"Town of Hamilton","url":"https://www.townofhamiltonwa.com/","website":"https://www.townofhamiltonwa.com/","cities":["Hamilton"],"region":"Skagit County","country":"US","category":"Community","type":"html_or_manual","enabled":false,"status":"No direct public feed identified","notes":"Look for local announcements; regional library is fallback."},
  {"id":"lyman-town","name":"Town of Lyman","url":"https://townoflyman.com/","website":"https://townoflyman.com/","cities":["Lyman"],"region":"Skagit County","country":"US","category":"Community","type":"html_or_manual","enabled":false,"status":"No direct public feed identified","notes":"Look for local announcements; regional library is fallback."},
  {"id":"bellingham-trivia","name":"Bellingham.org trivia guide","url":"https://www.bellingham.org/itineraries/where-to-play-trivia-in-bellingham-and-whatcom-county-","website":"https://www.bellingham.org/itineraries/where-to-play-trivia-in-bellingham-and-whatcom-county-","cities":["Lynden","Bellingham","Ferndale","Blaine","Everson","Nooksack","Sumas","Deming"],"region":"Whatcom County","country":"US","category":"Nightlife","type":"html_or_manual","enabled":false,"status":"Publisher guide confirmed","notes":"Use existing Bellingham event feed or Google Events; avoid double import."},
  {"id":"el-suenito","name":"El Sueñito Brewing","url":"https://www.elsuenitobrewing.com/events","website":"https://www.elsuenitobrewing.com/events","cities":["Bellingham"],"region":"Whatcom County","country":"US","category":"Nightlife","type":"html_or_manual","enabled":false,"status":"HTML listing verified","notes":"Wix individual events; use search hook, no collection feed verified."},
  {"id":"kulshan","name":"Kulshan Brewing","url":"https://kulshanbrewing.com/events","website":"https://kulshanbrewing.com/events","cities":["Bellingham"],"region":"Whatcom County","country":"US","category":"Nightlife","type":"html_or_manual","enabled":false,"status":"Event page checked","notes":"Squarespace event JSON returned no upcoming array entries. Use existing regional listings and check for renewed recurring schedules."},
  {"id":"schweinhaus","name":"Schweinhaus Biergarten","url":"https://www.schweinhaus.com/","website":"https://www.schweinhaus.com/","cities":["Bellingham"],"region":"Whatcom County","country":"US","category":"Nightlife","type":"html_or_manual","enabled":false,"status":"Publisher confirms Wednesday trivia","notes":"Use dated recurring entry with expiry; existing listings may overlap."},
  {"id":"bellingham-music","name":"Bellingham.org events","url":"https://www.bellingham.org/events","website":"https://www.bellingham.org/events","cities":["Lynden","Bellingham","Ferndale","Blaine","Everson","Nooksack","Sumas","Deming"],"region":"Whatcom County","country":"US","category":"Nightlife","type":"html_or_manual","enabled":false,"status":"Existing source; avoid duplicating","notes":"Existing Bellingham Events feed already covers live music, jazz, trivia and brewery events."}
];
const REGIONAL_GOOGLE_QUERIES = [
  {"city":"Lynden","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Lynden, Washington","engine":"google_events"},
  {"city":"Bellingham","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Bellingham, Washington","engine":"google_events"},
  {"city":"Ferndale","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Ferndale, Washington","engine":"google_events"},
  {"city":"Blaine","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Blaine, Washington","engine":"google_events"},
  {"city":"Everson","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Everson, Washington","engine":"google_events"},
  {"city":"Nooksack","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Nooksack, Washington","engine":"google_events"},
  {"city":"Sumas","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Sumas, Washington","engine":"google_events"},
  {"city":"Deming","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Deming, Washington","engine":"google_events"},
  {"city":"Mount Vernon","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Mount Vernon, Washington","engine":"google_events"},
  {"city":"Burlington","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Burlington, Washington","engine":"google_events"},
  {"city":"Anacortes","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Anacortes, Washington","engine":"google_events"},
  {"city":"Sedro-Woolley","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Sedro-Woolley, Washington","engine":"google_events"},
  {"city":"La Conner","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in La Conner, Washington","engine":"google_events"},
  {"city":"Concrete","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Concrete, Washington","engine":"google_events"},
  {"city":"Hamilton","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Hamilton, Washington","engine":"google_events"},
  {"city":"Lyman","country":"US","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Lyman, Washington","engine":"google_events"},
  {"city":"Abbotsford","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Abbotsford, British Columbia","engine":"google_events"},
  {"city":"Aldergrove","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Aldergrove, British Columbia","engine":"google_events"},
  {"city":"Langley","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Langley, British Columbia","engine":"google_events"},
  {"city":"Chilliwack","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Chilliwack, British Columbia","engine":"google_events"},
  {"city":"Mission","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Mission, British Columbia","engine":"google_events"},
  {"city":"Surrey","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Surrey, British Columbia","engine":"google_events"},
  {"city":"White Rock","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in White Rock, British Columbia","engine":"google_events"},
  {"city":"Delta","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Delta, British Columbia","engine":"google_events"},
  {"city":"Maple Ridge","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Maple Ridge, British Columbia","engine":"google_events"},
  {"city":"Pitt Meadows","country":"CA","query":"trivia live music jazz karaoke open mic brewery restaurant pop-up events in Pitt Meadows, British Columbia","engine":"google_events"}
];
const WEEKLY_RECURRING_FALLBACKS = [
  {"id":"kulshan-sunnyland-trivia","title":"Trivia Night at Sunnyland","venue":"Kulshan Sunnyland Taproom","address":"2238 James St, Bellingham, WA","city":"Bellingham","country":"US","timezone":"America/Los_Angeles","category":"Trivia","frequency":"weekly","weekday":"TU","startTime":"18:00","endTime":"20:00","startDate":"2026-10-13","until":"2026-12-29","sourceUrl":"https://www.bellingham.org/eventdetail/33382/trivia-night-at-sunnyland","status":"Term ended; renewal needed","enabled":false,"notes":"Fallback only; enable if not already sourced from direct/regional event listings; do not extend past stated expiry."},
  {"id":"kulshan-k2-trivia","title":"Trivia at K2","venue":"Kulshan Roosevelt Taproom","address":"1538 Kentucky St, Bellingham, WA","city":"Bellingham","country":"US","timezone":"America/Los_Angeles","category":"Trivia","frequency":"weekly","weekday":"WE","startTime":"19:00","endTime":"21:00","startDate":"2026-05-13","until":"2026-12-30","sourceUrl":"https://www.bellingham.org/eventdetail/32345/trivia-at-k2","status":"Expires today; renewal needed","enabled":false,"notes":"Fallback only; enable if not already sourced from direct/regional event listings; do not extend past stated expiry."},
  {"id":"schweinhaus-trivia","title":"Trivia Night","venue":"Schweinhaus Biergarten","address":"1330 N State St, Bellingham, WA","city":"Bellingham","country":"US","timezone":"America/Los_Angeles","category":"Trivia","frequency":"weekly","weekday":"WE","startTime":"19:00","endTime":"21:00","startDate":"2026-04-22","until":"2027-07-14","sourceUrl":"https://www.bellingham.org/eventdetail/32235/trivia-night","status":"Dated recurrence verified","enabled":false,"notes":"Fallback only; enable if not already sourced from direct/regional event listings; do not extend past stated expiry."},
  {"id":"stones-throw-trivia","title":"Trivia at Stones Throw Brewery","venue":"Stones Throw Brewery","address":"1009 Larrabee Ave, Bellingham, WA","city":"Bellingham","country":"US","timezone":"America/Los_Angeles","category":"Trivia","frequency":"weekly","weekday":"TH","startTime":"19:00","endTime":"21:00","startDate":"2026-12-31","until":"2027-12-30","sourceUrl":"https://www.bellingham.org/eventdetail/31327/trivia-at-stones-throw-brewery","status":"Dated recurrence verified; direct JSON preferred","enabled":false,"notes":"Fallback only; enable if not already sourced from direct/regional event listings; do not extend past stated expiry."},
  {"id":"beach-cat-trivia","title":"Trivia Night at Beach Cat","venue":"Beach Cat Bellingham","address":"1010 C St, Bellingham, WA","city":"Bellingham","country":"US","timezone":"America/Los_Angeles","category":"Trivia","frequency":"weekly","weekday":"TH","startTime":"18:30","endTime":null,"startDate":"2026-12-31","until":"2027-12-30","sourceUrl":"https://www.bellingham.org/eventdetail/31533/trivia-night-at-beach-cat","status":"Dated recurrence verified; end time not published","enabled":false,"notes":"Fallback only; enable if not already sourced from direct/regional event listings; do not extend past stated expiry."},
  {"id":"el-suenito-trivia","title":"Trivia Thursday","venue":"El Sueñito Brewing","address":"1926 Humboldt St, Bellingham, WA","city":"Bellingham","country":"US","timezone":"America/Los_Angeles","category":"Trivia","frequency":"weekly","weekday":"TH","startTime":"19:00","endTime":"21:00","startDate":"2026-12-03","until":"2026-12-03","sourceUrl":"https://www.elsuenitobrewing.com/event-details/trivia-thursday-bellingham-2026-12-03-19-00","status":"Weekly pattern confirmed but no current future end date; renewal needed","enabled":false,"notes":"Fallback only; enable if not already sourced from direct/regional event listings; do not extend past stated expiry."}
];
const UNRESOLVED_ICAL_CANDIDATES = [
  {"organization":"Bellingham Public Library","original_url":"https://bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8828","source_url":"https://bellinghampubliclibrary.libcal.com/calendar","status":"unresolved","verified_url":null,"event_count":null,"attempts":[{"url":"https://bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8828","http":200,"valid_ical":false,"event_count":null,"error":null},{"url":"https://www.bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8828","http":503,"valid_ical":false,"event_count":null,"error":"HTTP Error 503: Service Unavailable"}]},
  {"organization":"Bellingham Public Library","original_url":"https://bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8780","source_url":"https://bellinghampubliclibrary.libcal.com/calendar","status":"unresolved","verified_url":null,"event_count":null,"attempts":[{"url":"https://bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8780","http":200,"valid_ical":false,"event_count":null,"error":null},{"url":"https://www.bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8780","http":503,"valid_ical":false,"event_count":null,"error":"HTTP Error 503: Service Unavailable"}]},
  {"organization":"Bellingham Public Library","original_url":"https://bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8795","source_url":"https://bellinghampubliclibrary.libcal.com/calendar","status":"unresolved","verified_url":null,"event_count":null,"attempts":[{"url":"https://bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8795","http":200,"valid_ical":false,"event_count":null,"error":null},{"url":"https://www.bellinghampubliclibrary.libcal.com/ical_subscribe.php?src=p&cid=8795","http":503,"valid_ical":false,"event_count":null,"error":"HTTP Error 503: Service Unavailable"}]},
  {"organization":"Lynden High School","original_url":"https://lynden.wednet.edu/?post_type=tribe_events&tribe_events_cat=lynden-high-school&ical=1&eventDisplay=list","source_url":"https://lynden.wednet.edu/calendar/category/lynden-high-school/","status":"unresolved","verified_url":null,"event_count":null,"attempts":[{"url":"https://lynden.wednet.edu/?post_type=tribe_events&tribe_events_cat=lynden-high-school&ical=1&eventDisplay=list","http":200,"valid_ical":false,"event_count":null,"error":null},{"url":"https://www.lynden.wednet.edu/?post_type=tribe_events&tribe_events_cat=lynden-high-school&ical=1&eventDisplay=list","http":200,"valid_ical":false,"event_count":null,"error":null}]},
  {"organization":"Lynden Academy","original_url":"https://lynden.wednet.edu/?post_type=tribe_events&tribe_events_cat=lynden-academy&ical=1&eventDisplay=list","source_url":"https://lynden.wednet.edu/calendar/category/lynden-academy/","status":"unresolved","verified_url":null,"event_count":null,"attempts":[{"url":"https://lynden.wednet.edu/?post_type=tribe_events&tribe_events_cat=lynden-academy&ical=1&eventDisplay=list","http":200,"valid_ical":false,"event_count":null,"error":null},{"url":"https://www.lynden.wednet.edu/?post_type=tribe_events&tribe_events_cat=lynden-academy&ical=1&eventDisplay=list","http":200,"valid_ical":false,"event_count":null,"error":null}]},
  {"organization":"Trinity Western University Athletics","original_url":"https://gospartans.ca/sports/all/historicalroster","source_url":"https://gospartans.ca/calendar.aspx","status":"unresolved","verified_url":null,"event_count":null,"attempts":[{"url":"https://gospartans.ca/sports/all/historicalroster","http":200,"valid_ical":false,"event_count":null,"error":null},{"url":"https://gospartans.ca/calendar.ashx","http":404,"valid_ical":false,"event_count":null,"error":"HTTP Error 404: Not Found"},{"url":"https://www.gospartans.ca/sports/all/historicalroster","http":200,"valid_ical":false,"event_count":null,"error":null}]}
];

// PNW regional source adapters (verified 2026-12-30).
function feedUrlKey(u) {
  try { const a = new URL(u.replace(/^webcal:/i,'https:')); a.hash=''; a.searchParams.sort(); return a.href; }
  catch { return u; }
}
function registerNewFeeds() {
  const known = new Set(ICAL_FEEDS.map(f => feedUrlKey(f.url)));
  for (const feed of ADDITIONAL_ICAL_FEEDS) {
    if (!feed.enabled || known.has(feedUrlKey(feed.url))) continue;
    known.add(feedUrlKey(feed.url));
    ICAL_FEEDS.push(feed);
  }
}
function eventHash(...parts) { return createHash('sha256').update(parts.join('|')).digest('hex').slice(0,32); }
const PACIFIC = 'America/Los_Angeles';
// Lower Mainland BC is UTC-7 year-round from November 2026. Use the IANA zone,
 // with an explicit fallback for runtimes with stale timezone data.
function eventZone(region, value=Date.now()) {
  if (!['CA','BC'].includes(region)) return PACIFIC;
  return new Date(value).getTime() >= Date.parse('2026-03-08T10:00:00Z') ? 'Etc/GMT+7' : 'America/Vancouver';
}
function localDateTime(value, allDay = false, region='US') {
  if (allDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) return {date:value,time:'All Day'};
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return {date:'',time:'Check link'};
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:eventZone(region,d),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,time:allDay?'All Day':p.hour+':'+p.minute};
}
function icalDateWithZone(val,region="US",tzid="") {
  if (/^\d{8}T\d{6}Z$/i.test(val)) {
    const iso=val.slice(0,4)+'-'+val.slice(4,6)+'-'+val.slice(6,8)+'T'+val.slice(9,11)+':'+val.slice(11,13)+':'+val.slice(13,15)+'Z';
    return localDateTime(iso,false,region);
  }
  const wall=parseIcalDate(val);
  // Floating and venue-local TZID calendar values already express local wall time.
  if(!wall.date || wall.time==='All Day' || !tzid || /^(America\/(Los_Angeles|Vancouver)|Pacific Standard Time|US\/Pacific)$/i.test(tzid)) return wall;
  // Convert other explicitly named IANA zones to venue-local time, including DST.
  try {
    const target=Date.parse(wall.date+'T'+wall.time+':00Z'); let guess=target;
    const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:tzid,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    for(let i=0;i<3;i++){ const p=Object.fromEntries(fmt.formatToParts(new Date(guess)).map(x=>[x.type,x.value])); const seen=Date.parse(p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second+'Z'); guess+=target-seen; }
    return localDateTime(guess,false,region);
  } catch { return wall; }

}
function cleanText(s) { return decodeXml(stripHtml(String(s||''))).replace(/&nbsp;/g,' ').replace(/&#x([0-9a-f]+);|&#(\d+);/gi, (_,h,n)=>{const v=h?parseInt(h,16):Number(n);return v>=0&&v<=0x10ffff?String.fromCodePoint(v):'';}).trim(); }
function strictCity(location, towns) {
  const sorted=[...towns].sort((a,b)=>b.length-a.length);
  return sorted.find(t=>new RegExp('(?:^|[^a-z])'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:$|[^a-z])','i').test(location)) || '';
}
function regionalEndMarker(e) {
  if (!e?.date) return '';
  const t=e.time==='All Day'?'00:00':e.time;
  return /^\d{4}-\d{2}-\d{2}$/.test(e.date)&&/^\d{2}:\d{2}$/.test(t||'')?' [PNW_END:'+e.date+'T'+t+']':'';
}
function sourceRow(source, event) {
  const town = event.town || strictCity(event.location || '', source.cities) || (source.cities.length===1?source.cities[0]:'');
  // County-wide listing with no known venue: do not assign an arbitrary city.
  if (!town || !event.date || event.date < todayISO(source.country) || !event.title) return null;
  const category = source.category === 'Outdoors' ? 'Outdoors' : source.category === 'Nightlife' ? 'Music & Arts' : source.category === 'Library' ? 'Family' : 'Community';
  const group = source.category === 'Outdoors' ? 'Parks & Outdoors' : source.category === 'Library' ? 'Libraries' : 'Cities & Tourism';
  return {external_id:'regional-'+source.id+'-'+eventHash(event.key||event.title,event.idDate||event.date,event.idTime||event.time||'',event.location||''),
    title: cleanText(event.title), town, area:source.country==='CA'?'BC (~90 min)':source.region,
    region:source.country==='CA'?'BC':'US',event_date:event.date,time:event.time||'Check link',
    category,who:/teen/i.test(event.title)?'Teens':/kid|storytime|lego|youth/i.test(event.title)?'Family':'All Ages',
    frequency:'one-time',price:0,drive_min:town==='Lynden'?5:25,match_score:90,source:source.name,source_group:group,
    social_platform:'',url:event.url||source.website,image_url:/^https?:\/\//i.test(event.image||'')?event.image:'',description:cleanText([event.location,event.description].filter(Boolean).join('. ')).slice(0,220)+regionalEndMarker(event.end),
    _venue:event.location||''};
}
function googleTemplateDate(s,region='US') {
  if (/^\d{8}$/.test(s||'')) return {date:s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8),time:'All Day'};
  if (!/^\d{8}T\d{6}Z$/.test(s||'')) return {date:'',time:'Check link'};
  return localDateTime(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8)+'T'+s.slice(9,11)+':'+s.slice(11,13)+':'+s.slice(13,15)+'Z',false,region);
}
function parseRegionalSource(source,payload) {
  const rows=[];
  if (source.type==='squarespace_events') {
    if (!Array.isArray(payload?.upcoming)) throw new Error('Missing Squarespace upcoming collection');
    for(const x of payload.upcoming) {
      if(typeof x.startDate!=='number'||!x.id||!x.title)continue;
      const loc=x.location||{};
      rows.push(sourceRow(source,{key:x.id,title:x.title,...localDateTime(x.startDate,false,source.country),end:typeof x.endDate==='number'?localDateTime(x.endDate,false,source.country):null,idDate:localDateTime(x.startDate).date,idTime:localDateTime(x.startDate).time,location:[loc.addressTitle,loc.addressLine1,loc.addressLine2,loc.addressCountry].filter(Boolean).join(', '),url:new URL(x.fullUrl||source.website,source.website).href,image:typeof x.assetUrl==='string'?x.assetUrl:typeof x.image?.assetUrl==='string'?x.image.assetUrl:'',description:x.excerpt||''}));
    }
  } else if(source.type==='google_calendar_template_html') {
    for(const m of payload.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
      let u;try{u=new URL(decodeXml(m[1]),source.website);}catch{continue;}
      if(!['www.google.com','calendar.google.com'].includes(u.hostname)||!u.pathname.includes('/calendar/event')||u.searchParams.get('action')?.toUpperCase()!=='TEMPLATE')continue;
      const title=u.searchParams.get('text'),location=u.searchParams.get('location')||'';
      const rawDate=(u.searchParams.get('dates')||'').split('/')[0]; const dt=googleTemplateDate(rawDate,source.country), old=googleTemplateDate(rawDate);
      rows.push(sourceRow(source,{title,location,...dt,end:googleTemplateDate((u.searchParams.get('dates')||'').split('/')[1],source.country),idDate:old.date,idTime:old.time,url:source.website,description:u.searchParams.get('details')||''}));
    }
  } else if(source.type==='fairgrounds_table') {
    const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
    for(const section of payload.matchAll(/Public Event Calendar:\s*(\d{4})[\s\S]*?<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
      for(const row of section[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)];
        if(cells.length<2)continue;
        const title=cleanText(cells[0][1]),dates=cleanText(cells[1][1]);
        if(!title||title==='Event')continue;
        const href=cells[0][1].match(/href=["']([^"']+)["']/i)?.[1];
        let u=source.website;try{if(href)u=new URL(decodeXml(href),source.website).href;}catch{}
        for(const d of dates.matchAll(/\b([A-Za-z]+)\s+(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?/g)) {
          const m=months.indexOf(d[1].toLowerCase())+1;if(!m)continue;
          const date=section[1]+'-'+String(m).padStart(2,'0')+'-'+d[2].padStart(2,'0');
          const end=d[3]?section[1]+'-'+String(m).padStart(2,'0')+'-'+d[3].padStart(2,'0'):date;
          // Keep a multi-day ongoing fair visible; date label is the published start, not each day.
          if(end<todayISO())continue;
          rows.push(sourceRow(source,{title,date,time:'Check link',location:'Skagit County Fairgrounds, Mount Vernon',url:u,description:dates}));
        }
      }
    }
  } else if(source.type==='tourism_event_cards') {
    for(const m of payload.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*class=["'][^"']*\bevent-card\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const title=cleanText(m[2].match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]),date=m[2].match(/<time\b[^>]*datetime=["'](\d{4}-\d{2}-\d{2})/i)?.[1];
      if(!title||!date)continue;
      const url=new URL(decodeXml(m[1]),source.website).href;
      rows.push(sourceRow(source,{title,date,time:'Check link',location:'Chilliwack',url,description:cleanText(m[2].match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1])}));
    }
  }
  return [...new Map(rows.filter(Boolean).map(r=>[r.external_id,r])).values()];
}
async function fetchRegionalEvents() {
  const results=await Promise.all(REGIONAL_SOURCES.map(async source=>{
    try {
      const res=await fetch(source.url,{headers:{'User-Agent':'PNWEventsBot/2.0'},signal:AbortSignal.timeout(15000)});
      if(!res.ok)throw Error('HTTP '+res.status);
      const data=source.type==='squarespace_events'?await res.json():await res.text();
      const rows=parseRegionalSource(source,data);
      console.log('Regional '+source.name+': '+rows.length);
      return rows;
    }catch(err){console.log('Regional '+source.name+' skipped: '+err.message);return [];}
  }));
  return results.flat();
}
function normalizeIdentity(v) { return String(v||'').replace(/\s*\[PNW_END:[^\]]+\]/g,'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim(); }
function eventBase(r) { return [normalizeIdentity(r.title),normalizeIdentity(r.town),r.event_date].join('|'); }
function knownTime(v) {
  const s=String(v||'');
  const m=s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if(m)return String((Number(m[1])%12)+(m[3].toLowerCase()==='pm'?12:0)).padStart(2,'0')+':'+(m[2]||'00');
  const h=s.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if(h)return h[1].padStart(2,'0')+':'+h[2];
  return /^all day$/i.test(s)?'all-day':'';
}
function eventSpecificUrl(r) {
  try {
    const u=new URL(r.url);
    if(/\.ics$|ical|\/feed\/?$|\/calendar\/?$|\/events\/?$/i.test(u.pathname)||u.searchParams.has('ical')||u.searchParams.has('feed')||u.hostname==='www.google.com')return '';
    if(u.pathname.split('/').filter(Boolean).length===0)return '';
    u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^fbclid$|^gclid$/i.test(k))u.searchParams.delete(k);
    u.searchParams.sort();return u.href;
  }catch{return '';}
}
function sameEvent(a,b) {
  if(a.external_id===b.external_id)return true;
  if(a._uid&&b._uid&&a._uid===b._uid&&a.event_date===b.event_date&&knownTime(a.time)===knownTime(b.time))return true;
  if(eventBase(a)!==eventBase(b))return false;
  const at=knownTime(a.time),bt=knownTime(b.time);
  if(at&&bt&&at!==bt)return false; // preserve two showtimes
  const au=eventSpecificUrl(a),bu=eventSpecificUrl(b);
  if(au&&au===bu)return true;
  const av=normalizeIdentity(a._venue),bv=normalizeIdentity(b._venue);
  const ad=normalizeIdentity(a.description),bd=normalizeIdentity(b.description);
  // New source aliases: same dated/timed event at the same named venue, even if one source adds a street address.
  const vp=v=>normalizeIdentity(String(v||"").split(/[,\n]/)[0]);
  if((String(a.external_id).startsWith("expanded-")||String(b.external_id).startsWith("expanded-"))&&at&&at===bt&&vp(a._venue).length>=6&&vp(a._venue)===vp(b._venue))return true;
  if (av && av.length>8 && bd.includes(av)) return true;
  if (bv && bv.length>8 && ad.includes(bv)) return true;
  if(av&&bv&&av!==bv&&!av.includes(bv)&&!bv.includes(av))return false;
  if(av&&bv&&(av===bv||av.includes(bv)||bv.includes(av)))return true;
  // Same publisher and matching date/time: retain different locations or descriptions.
  if(at && at===bt && normalizeIdentity(a.source)===normalizeIdentity(b.source) &&
     String(a.url||'')===String(b.url||'') && ad===bd) return true;
  // Generic names can happen at different venues. Avoid collapsing them without venue evidence.
  const generic=/^(trivia( night)?|live music|open mic|karaoke|story ?time|bingo|music bingo|market|concert|game night)$/i.test(normalizeIdentity(a.title));
  return !generic && !!at && at===bt && normalizeIdentity(a.title).split(' ').length>=3;
}
async function existingUpcomingEvents() {
  const out=[];const pageSize=1000;
  const base=SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/events';
  for(let offset=0;;offset+=pageSize) {
    const q=new URLSearchParams({select:'external_id,title,town,event_date,time,url,image_url,source,description,venue_location',event_date:'gte.'+todayISO(),order:'external_id.asc',limit:String(pageSize),offset:String(offset)});
    const res=await fetch(base+'?'+q,{headers:{apikey:SUPABASE_SECRET_KEY,Authorization:'Bearer '+SUPABASE_SECRET_KEY},signal:AbortSignal.timeout(20000)});
    if(!res.ok)throw Error('Cannot verify existing events before sync (HTTP '+res.status+'); no events written');
    const rows=await res.json();if(!Array.isArray(rows))throw Error('Invalid existing event response');
    out.push(...rows.map(r=>({...r,_venue:r.venue_location||""})));
    if(rows.length<pageSize)break;
  }
  return out;
}
function dedupeEvents(rows,existing=[]) {
  const byId=new Map(existing.map(r=>[r.external_id,r]));
  const buckets=new Map(), raceLinks=new Map();
  // GBRC publishes one race per event URL and day; another calendar may give a different town label or outdated start time.
  const isGBRC=r=>String(r.external_id||"").startsWith("expanded-gbrc-races-");
  const raceKey=r=>{const u=eventSpecificUrl(r);return u?[normalizeIdentity(r.title),r.event_date,u].join("|"):"";};
  const add=r=>{const k=eventBase(r);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(r);const rk=raceKey(r);if(rk){if(!raceLinks.has(rk))raceLinks.set(rk,[]);raceLinks.get(rk).push(r);}};
  for(const e of existing)add(e);
  const kept=new Map(),uids=new Map(),seriesSlots=new Map();
  const recurring=r=>String(r.external_id||'').startsWith('expanded-recurring-');
  const kind=r=>(normalizeIdentity(r.title).match(/\b(trivia|karaoke|open mic|jam)\b/)||[])[0]||'';
  const slot=r=>[normalizeIdentity(r.town),r.event_date,knownTime(r.time),kind(r)].join('|');
  const venue=r=>normalizeIdentity(String(r._venue||'').split(',')[0]);
  const sameSeries=(a,b)=>{const v=venue(a),w=venue(b);return !!kind(a)&&!!knownTime(a.time)&&v.length>=6&&w.length>=6&&(v===w||v.startsWith(w+' ')||w.startsWith(v+' '))};
  const track=r=>{if(!kind(r)||!knownTime(r.time))return;const k=slot(r);if(!seriesSlots.has(k))seriesSlots.set(k,[]);seriesSlots.get(k).push(r)};
  existing.forEach(track);
  for(const row of rows) {
    if(!row?.external_id||!row.title)continue;
    // Do not insert bad new records; retain exact existing ID for reversible status updates.
    if(qualityReason(row)&&!byId.has(row.external_id))continue;
    const exactExisting=byId.get(row.external_id);
    if(exactExisting){if(eventLinkKind(row.url)!=="direct"&&eventLinkKind(exactExisting.url)==="direct")row.url=exactExisting.url;if(!row.image_url&&exactExisting.image_url)row.image_url=exactExisting.image_url;kept.set(row.external_id,row);add(row);track(row);if(row._uid)uids.set([row._uid,row.event_date,knownTime(row.time)].join('|'),row.external_id);continue;}
    if(kept.has(row.external_id)){kept.set(row.external_id,row);continue;}
    const uidKey=row._uid?[row._uid,row.event_date,knownTime(row.time)].join('|'):'';
    if(uidKey&&uids.has(uidKey))continue;
    const rk=raceKey(row);
    const raceMatch=rk&&(raceLinks.get(rk)||[]).find(x=>isGBRC(row)||isGBRC(x));
    const match=raceMatch||(buckets.get(eventBase(row))||[]).find(x=>sameEvent(row,x))||(recurring(row)?(seriesSlots.get(slot(row))||[]).find(x=>sameSeries(row,x)):null);
    if(match)continue; // retain existing canonical row; do not create new cross-source ID.
    kept.set(row.external_id,row);add(row);track(row);if(uidKey)uids.set(uidKey,row.external_id);
  }
  return [...kept.values()].map(({_uid,_venue,...row})=>({...row,venue_location:typeof _venue==='string'&&_venue.trim()?_venue.trim().slice(0,350):null}));
}

function recurringFallbackEvents(actual, today=todayISO()) {
  const out=[];
  const wd={SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};
  for (const f of WEEKLY_RECURRING_FALLBACKS) {
    // End dates are authoritative; never guess a renewal or generate beyond that date.
    if (!f.until || f.until<today || f.status.includes('renewal needed') || f.status.includes('renewal confirmation')) continue;
    for(let i=0;i<28;i++) {
      const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);
      const date=d.toISOString().slice(0,10);
      if(date<f.startDate||date>f.until||d.getUTCDay()!==wd[f.weekday])continue;
      const venue=normalizeIdentity(f.venue);
      const venueWords=venue.split(' ').filter(w=>w.length>4);
      const address=normalizeIdentity(f.address).split(' ').slice(0,3).join(' ');
      const matching=actual.some(r=>{
        if (r.event_date!==date||normalizeIdentity(r.town)!==normalizeIdentity(f.city)||!(/trivia/i.test([r.title,r.description].join(' '))))return false;
        const t=knownTime(r.time);if(t&&t!==f.startTime)return false;
        const hay=normalizeIdentity([r.title,r._venue,r.description,r.source,r.url].join(' '));
        return hay.includes(venue)||hay.includes(address)||venueWords.every(w=>hay.includes(w));
      });
      if(matching)continue;
      const row=sourceRow({id:f.id,name:f.venue,country:'US',region:'Whatcom County',cities:[f.city],category:'Nightlife',website:f.sourceUrl},{key:f.id,title:f.title,date,time:f.startTime,end:f.endTime?{date,time:f.endTime}:null,location:f.venue+', '+f.address,url:f.sourceUrl,description:'Weekly event, published through '+f.until});
      if(row)out.push(row);
    }
  }
  return out;
}

function regionalGoogleQueries() {
  // Preserve original Bellingham query; add a capped rotating set by town and official listing.
  // Set SERPAPI_EXTRA_QUERIES=0 to retain the prior API call budget, max 5 per run.
  const extra=Math.max(0,Math.min(5,Number.parseInt(process.env.SERPAPI_EXTRA_QUERIES||'1',10)||0));
  const choices=[...REGIONAL_GOOGLE_QUERIES,...HTML_EVENT_SOURCES.filter(s=>!s.adapter).map(s=>({city:s.cities[0],country:s.country,query:s.name+' upcoming events '+s.cities[0]}))];
  const offset=(Math.floor(Date.now()/86400000)+new Date().getUTCHours())%choices.length;
  return [{query:'events in Bellingham WA',city:'Bellingham',country:'US'},...Array.from({length:extra},(_,i)=>choices[(offset+i)%choices.length])];
}
function parseGoogleEventDate(ev,today=todayISO()) {
  const raw=String(ev.date?.start_date||'');
  if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw;
  const m=raw.match(/^([A-Za-z]{3,9})\s+(\d{1,2})(?:,?\s+(\d{4}))?/);
  if(!m)return '';
  const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const month=months.indexOf(m[1].slice(0,3).toLowerCase())+1;if(!month)return '';
  let year=m[3]?Number(m[3]):Number(today.slice(0,4));
  let date=year+'-'+String(month).padStart(2,'0')+'-'+m[2].padStart(2,'0');
  if(!m[3]&&date<today){year++;date=year+date.slice(4);}
  return date;
}

registerNewFeeds();

const NEWS_BLOCKLIST = /\b(police|arrest|crash|fatal|construction|detour|obituary|budget|council|ordinance|zoning|press release|closure|advisory|crime|news|opinion|editorial|election|vote|ballot|tax|levy|hearing|meeting minutes|agenda)\b/i;

function todayISO(region='US') {
  return localDateTime(Date.now(),false,region).date;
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
  const towns = ['Lynden', 'Bellingham', 'Ferndale', 'Blaine', 'Sumas', 'Everson', 'Deming', 'Nooksack', 'Mount Vernon', 'Burlington', 'Anacortes', 'Sedro-Woolley', 'La Conner', 'Concrete', 'Hamilton', 'Lyman', 'Abbotsford', 'Aldergrove', 'Langley', 'Chilliwack', 'White Rock', 'Surrey', 'Mission', 'Richmond', 'Burnaby', 'Coquitlam', 'Port Coquitlam', 'Port Moody', 'North Vancouver', 'West Vancouver', 'Vancouver', 'Delta', 'New Westminster', 'Maple Ridge', 'Pitt Meadows'];
  const hit = strictCity(loc, towns);
  return hit || fallback;
}

async function fetchOneIcalFeed(feed, today) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(feed.url, { headers: { 'User-Agent': 'PNWEventsBot/1.0' }, signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) {reportSource("iCalendar",feed,[],["HTTP "+res.status]);return [];}
    const raw = (await res.text()).replace(/\r?\n[ \t]/g, '');
    const blocks = raw.split('BEGIN:VEVENT').slice(1);
    const items = [];
    for (const block of blocks) {
      const get = key => {
        const m = block.match(new RegExp(`^${key}(?:;[^:]*)?:(.*)$`, 'im'));
        return m ? m[1].replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').trim() : '';
      };
      const title = get('SUMMARY');
      const legacyDt = parseIcalDate(get('DTSTART'));
      const dtRaw=get('DTSTART');
      const tzid=block.match(/^DTSTART;[^:\r\n]*TZID="?([^;:"\r\n]+)"?/im)?.[1]||'';
      const dt = icalDateWithZone(dtRaw,feed.region,tzid);
      const endRaw=get('DTEND'),endZone=block.match(/^DTEND;[^:\r\n]*TZID="?([^;:"\r\n]+)"?/im)?.[1]||tzid;
      const end=endRaw?icalDateWithZone(endRaw,feed.region,endZone):null;
      const endMarker=end?.date&&(end.time==='All Day'||/^\d{2}:\d{2}$/.test(end.time))?' [PNW_END:'+end.date+'T'+(end.time==='All Day'?'00:00':end.time)+']':'';
      const priorDt=icalDateWithZone(dtRaw); // retain IDs assigned by v9.2
      // Retain cancellation evidence on exact existing IDs; new cancelled records are skipped by quality gate.
      const cancelled=/^(cancelled|canceled)$/i.test(get('STATUS'));
      if (feed.school && /\b(elementary|kindergarten|preschool|grade[s]?\s*(?:[kK]|[1-7])(?![0-9])|block rotation|non-instructional day|no school|staff meeting|professional development|early dismissal)\b/i.test(title)) continue;
      if (feed.mixedGrades && !/\b(high school|secondary|senior|grade[s]?\s*(?:8|9|10|11|12)|varsity|graduat|grad\b|theatre|theater|concert|musical|sports|athletic|tournament)\b/i.test(title)) continue;
      if (!title || !dt.date || dt.date < todayISO(feed.region)) continue;
      const location = get('LOCATION');
      const rawDesc=get('DESCRIPTION')||get('X-ALT-DESC');
      const linkDescription=[get('DESCRIPTION'),get('X-ALT-DESC')].filter(Boolean).join(' ');
      const providedImage=[get('IMAGE'),get('ATTACH'),rawDesc.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i)?.[1]].find(v=>/^https?:\/\//i.test(v||'')&&/\.(?:jpeg|jpg|png|webp|gif)(?:[?#]|$)/i.test(v));
      const desc = stripHtml(rawDesc).slice(0, 220);
      const url = eventOfficialUrl({url:get('URL')||feed.url,description:linkDescription}) || get('URL') || feed.url;
      const uid = get('UID') || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
      const town = feed.regionWide ? strictCity(location,feed.cities) : inferTownFromLocation(`${location} ${title}`, feed.town);
      if (!town) continue;

      items.push({
        external_id: feed.newFeed ? 'ical-'+feed.id+'-'+eventHash(uid,priorDt.date,priorDt.time) : `ical-${feed.id}-${uid}-${legacyDt.date}`.slice(0,120),
        _uid: get('UID'), _venue: location,
        title: cancelled && !/\bcancell?ed\b/i.test(title) ? title+' - CANCELLED' : title,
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
        image_url: providedImage || '',
        description: (location ? `${location}. ${desc}`.slice(0, 220) : desc)+endMarker
      });
      if (items.length >= 25) break; // cap per feed so Supabase stays snappy
    }
    reportSource("iCalendar",feed,items);return items;
  } catch (err) {
    reportSource("iCalendar",feed,[],[err]);clearTimeout(timer);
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
  const results = [];
  for (const search of regionalGoogleQueries()) {
  const url = `https://serpapi.com/search.json?engine=google_events&q=${encodeURIComponent(search.query)}&hl=en&gl=${search.country==='CA'?'ca':'us'}&api_key=${encodeURIComponent(SERPAPI_KEY)}`;
  try {
    const res = await fetch(url,{signal:AbortSignal.timeout(15000)});
    if (!res.ok) {
      console.log(`SerpApi skipped: HTTP ${res.status}`);
      continue;
    }
    const json = await res.json();
    if (json.error) {
      console.log(`SerpApi error: ${json.error}`);
      continue;
    }
    const items = json.events_results || [];
    console.log(`SerpApi ok: ${items.length} Google Events found`);
    results.push(...items.flatMap((ev, i) => {
      const addr = (ev.address || []).join(', ');
      const town = inferTownFromLocation(addr, search.city);
      const date = parseGoogleEventDate(ev,todayISO(search.country));
      if (!date || date < todayISO(search.country) || !ev.title) return [];
      const bc = ['Abbotsford','Aldergrove','Langley','Chilliwack','Mission','Surrey','White Rock','Delta','Richmond','New Westminster','Burnaby','Coquitlam','Port Coquitlam','Port Moody','Maple Ridge','Pitt Meadows','Vancouver','North Vancouver','West Vancouver'].includes(town);
      const skagit = ['Mount Vernon','Burlington','Anacortes','Sedro-Woolley','La Conner','Concrete','Hamilton','Lyman'].includes(town);
      const slug = (ev.title || `ev-${i}`).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50);
      return [{
        _venue: addr,
        external_id: search.query==='events in Bellingham WA' ? `g-${slug}-${ev.date?.start_date || todayISO()}`.slice(0,120) : 'g-regional-'+eventHash(slug,town,date,ev.date?.when||'',addr),
        title: ev.title,
        town,
        area: bc ? 'BC (~90 min)' : skagit ? 'Skagit County' : 'Whatcom County',
        region: bc ? 'BC' : 'US',
        event_date: date,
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
        url: eventOfficialUrl({url:ev.link||'',description:ev.description||''}) || (Array.isArray(ev.ticket_info)?ev.ticket_info.map(t=>eventOfficialUrl({url:t.link||''})).find(Boolean):'') || ev.link || '',
        image_url: ev.thumbnail || '',
        description: (ev.description || addr || '').slice(0, 220)
      }];
    }));
  } catch (err) {
    console.log(`SerpApi failed: ${err.message}`);
  }
  }
  return results;
}

async function fetchRssEvents() {
  const out = [];
  for (const feed of RSS_FEEDS) {
    const before=out.length;
    try {
      const res = await fetch(feed.url, { headers: { 'User-Agent': 'PNWEventsBot/1.0' } });
      if (!res.ok) {reportSource("RSS",feed,[],["HTTP "+res.status]);continue;}
      const xml = await res.text();
      const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
      for (const block of items.slice(0, 12)) {
        const title = extractTag(block, 'title');
        const desc = extractTag(block, 'description');
        const link = extractTag(block, 'link') || feed.url;
        const pubDate = extractTag(block, 'pubDate');
        if (!title || NEWS_BLOCKLIST.test(`${title} ${desc}`)) continue;
        // A publication timestamp is only a discovery date, never a rolling future date.
        const eventDate = pubDate ? localDateTime(pubDate,false,feed.region).date : '';
        if(!eventDate || eventDate < todayISO(feed.region)) continue;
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
      reportSource("RSS",feed,out.slice(before));
    } catch (err) {
      reportSource("RSS",feed,[],[err]);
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
        _venue: [venue?.name,venue?.address?.line1,city].filter(Boolean).join(', '),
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
      _venue: [ev.location?.address1,ev.location?.city].filter(Boolean).join(', '),
      title: ev.name,
      town: ev.location?.city || 'Bellingham',
      area: ev.location?.country === 'CA' ? 'BC (~90 min)' : 'Whatcom County',
      region: ev.location?.country === 'CA' ? 'BC' : 'US',
      event_date: ev.time_start ? localDateTime(ev.time_start,false,ev.location?.country).date : todayISO(ev.location?.country),
      time: ev.time_start ? localDateTime(ev.time_start,false,ev.location?.country).time : 'Check link',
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
  if (!rows.length) { console.log('No rows to upsert.'); await writeHealthSummary({success:true});return; }
  const existing = await existingUpcomingEvents();
  const deduped = dedupeEvents(markPublishedWeekly(rows),existing);
  console.log('Deduplication: '+rows.length+' candidates, '+deduped.length+' upserts, '+(rows.length-deduped.length)+' suppressed.');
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
  await writeHealthSummary({candidates:rows.length,upserts:deduped.length,suppressed:rows.length-deduped.length,success:true});
}

try {
if(process.env.PNW_EXPANDED_ONLY==="1"){
  console.log("Free expanded publisher calendars only; skipping paid/search API fetches.");
  await upsertToSupabase((await Promise.all([fetchExpandedEvents(),fetchCommunityEvents(),fetchDiscoveryEvents(),fetchRecurringDiscovery()])).flat());
} else {
const [icalEvents, rssEvents, googleEvents, tmEvents, yelpEvents, regionalEvents, expandedEvents, communityEvents, discoveryEvents, recurringDiscovery] = await Promise.all([
  fetchIcalEvents(),
  fetchRssEvents(),
  fetchGoogleEventsViaSerpApi(),
  fetchTicketmasterEvents(),
  fetchYelpEvents(),
  fetchRegionalEvents(),
  fetchExpandedEvents(),
  fetchCommunityEvents(),
  fetchDiscoveryEvents(),
  fetchRecurringDiscovery()
]);
const allEvents = [...icalEvents, ...rssEvents, ...googleEvents, ...tmEvents, ...yelpEvents, ...regionalEvents, ...expandedEvents, ...communityEvents, ...discoveryEvents];
const recurringEvents = recurringFallbackEvents(allEvents);
await upsertToSupabase([...allEvents, ...recurringEvents, ...recurringDiscovery]);
}
} catch(error){await writeHealthSummary({success:false});throw error;}
