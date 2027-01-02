// Pure shared discovery/calendar utilities. No external services or tracking.
function pnwStartTime(time){
 const raw=String(time||'').trim(), range=raw.match(/^(\d{1,2}(?::\d{2})?)\s*[-–—]\s*\d{1,2}(?::\d{2})?\s*(am|pm)\b/i);
 const m=(range?range[1]+' '+range[2]:raw).match(/^(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i);
 if(!m||(!m[2]&&!m[3])||+m[1]>23||+m[2]>59)return '';
 let h=+m[1];if(m[3]){if(h<1||h>12)return '';h=h%12+(m[3][0].toLowerCase()==='p'?12:0);}
 return String(h).padStart(2,'0')+':'+(m[2]||'00');
}
function pnwAddDays(date,days){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function pnwConfirmedFree(ev){
 const s=[ev.title,ev.desc||ev.description].join(' ');
 return Number(ev.price)===0&&!/\b(?:not free|no free admission|free with (?:paid|purchase)|free for members only|free parking|free refreshments)\b/i.test(s)&&(/\b(?:free admission|free to attend|no admission (?:charge|fee)|admission is free|free event|free entry|no cost to attend|at no cost)\b/i.test(s)||/^free\s/i.test(ev.title||'')||/\bprice:\s*free\b/i.test(s));
}
function pnwFamilyFriendly(ev){
 const text=[ev.title,ev.desc||ev.description,ev.category].join(' ');
 return !/\b(?:18\+|19\+|21\+|adults only|adult only|adult-only|no children)\b/i.test(text)&&(ev.who==='Family'||ev.category==='Family'||/\b(?:family|families|children|kids|storytime|all ages)\b/i.test(text));
}
function pnwQuickMatch(ev,quick,today,drive){
 if(quick.free&&!pnwConfirmedFree(ev))return false;
 if(quick.family&&!pnwFamilyFriendly(ev))return false;
 if(quick.near&&(drive==null||drive>30))return false;
 if(quick.tonight&&(ev.date!==today||!pnwStartTime(ev.time)||pnwStartTime(ev.time)<'17:00'))return false;
 return true;
}
function pnwCalendarData(ev,region,end,link){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(ev.date||'')||ev.frequency==='permanent')return null;
 const start=pnwStartTime(ev.time),date=ev.date, tz=region==='BC'?'America/Phoenix':'America/Los_Angeles';
 const stamp=(d,t)=>d.replaceAll('-','')+'T'+t.replace(':','')+'00';
 // Unknown times are explicitly date-only; never invent an exact start/end.
 // Separate timed entries without a published ending time omit DTEND.
 const allDay=!start,explicitEnd=end&&end>date+'T'+(start||'00:00')?end:'';
 const description=[ev.desc||ev.description||'',!start?'Time not published — confirm with organizer.':!explicitEnd?'End time not published — confirm with organizer.':'',link].filter(Boolean).join('\n').replace(/\s*\[PNW_END:[^\]]+\]/g,'');
 return {title:ev.title||'Event',location:[ev.venue||ev.venueLocation||ev.venue_location,ev.town,region==='BC'?'BC, Canada':'WA, USA'].filter(Boolean).join(', '),description,allDay,tz,start:allDay?date.replaceAll('-',''):stamp(date,start),end:allDay?(explicitEnd&&explicitEnd.slice(11)==='00:00'?explicitEnd.slice(0,10):pnwAddDays(date,1)).replaceAll('-',''):explicitEnd?stamp(explicitEnd.slice(0,10),explicitEnd.slice(11)):''};
}
function pnwCalendarText(d,id,now=new Date()){
 const esc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
 const fold=s=>{let a='',line='',size=0;for(const c of s){const n=new TextEncoder().encode(c).length;if(size+n>73){a+=line+'\r\n';line=' ';size=1;}line+=c;size+=n;}return a+line;};
 const utcStamp=value=>{if(d.allDay)return value;const m=value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);if(!m)return value;const local=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+m[6]);let t=local;for(let i=0;i<3;i++){const f=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:d.tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));const wall=Date.UTC(+f.year,+f.month-1,+f.day,+f.hour,+f.minute,+f.second);t+=local-wall;}return new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');};
 const dt=d.allDay?';VALUE=DATE:':':';
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PNW Events//Calendar Export//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+esc(String(id).replace(/[^a-zA-Z0-9_-]/g,'-'))+'@pnwevents.app','DTSTAMP:'+now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),'DTSTART'+dt+utcStamp(d.start),...(d.end?['DTEND'+dt+utcStamp(d.end)]:[]),'SUMMARY:'+esc(d.title),'LOCATION:'+esc(d.location),'DESCRIPTION:'+esc(d.description),'END:VEVENT','END:VCALENDAR'].map(fold).join('\r\n')+'\r\n';
}
function pnwGoogleCalendar(d){
 const q=new URLSearchParams({action:'TEMPLATE',text:d.title,dates:d.start+'/'+(d.end||d.start),details:d.description,location:d.location,ctz:d.tz});
 return 'https://calendar.google.com/calendar/render?'+q;
}
export {pnwStartTime,pnwAddDays,pnwConfirmedFree,pnwFamilyFriendly,pnwQuickMatch,pnwCalendarData,pnwCalendarText,pnwGoogleCalendar};
