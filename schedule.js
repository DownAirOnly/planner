(function(){
"use strict";
const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const DOMAINS={work:{label:"Work",color:"work"},school:{label:"School",color:"school"},personal:{label:"Personal",color:"personal"}};
const esc=(v)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ic=(name,extra="")=>'<svg class="icon '+extra+'" aria-hidden="true"><use href="./icons.svg#'+name+'"></use></svg>';
const pad=n=>String(n).padStart(2,"0");
const localDate=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const fromDate=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||"");if(!m)return null;const d=new Date(+m[1],+m[2]-1,+m[3]);return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3]?d:null;};
const shiftDate=(d,num)=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+num);return x;};
const labelDate=s=>{const d=fromDate(s);return d?d.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}):s;};
const fullDate=s=>{const d=fromDate(s);return d?d.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"}):s;};
const clock=t=>{if(!t)return"";const bits=t.split(":");let h=+bits[0];return (h%12||12)+":"+bits[1]+" "+(h>=12?"PM":"AM");};
const uid=()=>crypto&&crypto.randomUUID?crypto.randomUUID():"event-"+Date.now()+"-"+Math.floor(Math.random()*99999);
const fmtTime=e=>e.allDay?"All day":[clock(e.startTime),clock(e.endTime)].filter(Boolean).join("–");
const timekeeping=window.CommandTimekeeping;

const ASSIGNMENTS=[["","Not set"],["lead","Lead"],["support","Area Support"],["zones","Zones"],["rtc","RTC"],["detail","Detail"],["other","Other"]];
const ZONE_COLORS=[["","Choose zone"],["red","Red Zone"],["orange","Orange Zone"],["yellow","Yellow Zone"],["green","Green Zone"],["blue","Blue Zone"],["purple","Purple Zone"]];
const PARKS=[["IOA","Islands of Adventure"],["USF","Universal Studios Florida"],["CityWalk","CityWalk"],["Other","Other"]];
const assignmentLabel=e=>e.assignment==="zones"?(ZONE_COLORS.find(x=>x[0]===e.zoneColor)?.[1]||"Zones"):(ASSIGNMENTS.find(x=>x[0]===e.assignment)?.[1]||"");
const displayLocation=e=>{
 const loc=String(e.location||"").replace(/^IOA\s*[·/-]\s*/i,"").trim().replace(/^Hogsmeade(?: Village)?$/i,"Hogsmeade Village");
 const park=e.park||(/^(?:IOA|USF|CityWalk)\b/.exec(e.location||"")?.[0])||"IOA";
 if(e.domain!=="work")return loc;
 return park==="IOA"?loc:[park,loc].filter(Boolean).join(" · ");
};
const workMeta=e=>{const assignment=assignmentLabel(e)+(e.assignmentEstimated?" (suggested)":"");const area=displayLocation(e)+(e.locationEstimated?" (suggested)":"");return [assignment,area].filter(Boolean).join(" · ");};
const zoneStyle=e=>e.assignment==="zones"&&!!e.zoneColor&&ZONE_COLORS.some(x=>x[0]===e.zoneColor)?' zone-'+e.zoneColor:"";
const options=(arr,value)=>arr.map(([key,label])=>'<option value="'+esc(key)+'" '+(key===value?"selected":"")+'>'+esc(label)+'</option>').join("");
function workFields(e,suffix){
 const name=(field)=>field+(suffix!==""?"-"+suffix:"");
 const loc=String(e.location||"").replace(/^(?:IOA|USF|CityWalk)\s*[·/-]\s*/i,"").trim();
 return '<div class="work-fields">'+
  '<div class="field"><label>What am I doing?</label><select name="'+name("assignment")+'" class="work-assignment-select">'+options(ASSIGNMENTS,e.assignment||"")+'</select></div>'+
  '<div class="field work-zone-field" '+(e.assignment==="zones"?"":"hidden")+'><label>Zone color</label><select name="'+name("zoneColor")+'">'+options(ZONE_COLORS,e.zoneColor||"")+'</select></div>'+
  '<div class="form-grid"><div class="field"><label>Park</label><select class="work-park-select" name="'+name("park")+'">'+options(PARKS,e.park||"IOA")+'</select></div>'+
  '<div class="field"><label class="work-location-label">'+(e.park&&e.park!=="IOA"?"Area":"Island")+' (optional)</label><input name="'+name("location")+'" value="'+esc(loc)+'" placeholder="'+(e.park&&e.park!=="IOA"?"Area or location":"Hogsmeade Village")+'"></div></div>'+
 '</div>';
}

const keyDate=d=>d.getDay();
function visibleOnDate(e,iso){
 if(!e||!iso||!e.date||iso<e.date)return false;
 if(e.repeat==="weekly"){
   if(e.until&&iso>e.until)return false;
   const d=fromDate(iso);return !!d&&Array.isArray(e.weekdays)&&e.weekdays.includes(d.getDay());
 }
 return e.date===iso;
}
function parseIso(value){
 const d=fromDate(value);return d?localDate(d):"";
}
function parseDateLoose(raw,year){
 const s=String(raw).replace(/[|]/g," ");
 let m=s.match(/\b(20\d{2})[-\/](\d{1,2})[-\/](\d{1,2})\b/);
 if(m){const d=new Date(+m[1],+m[2]-1,+m[3]);if(d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3])return {iso:localDate(d),matched:m[0]};}
 m=s.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/);
 if(m){let y=m[3]?+m[3]:year;if(y<100)y+=2000;const d=new Date(y,+m[1]-1,+m[2]);if(d.getFullYear()===y&&d.getMonth()===+m[1]-1&&d.getDate()===+m[2])return{iso:localDate(d),matched:m[0]};}
 m=s.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i);
 if(m){const names=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];const month=names.findIndex(x=>m[1].toLowerCase().startsWith(x));const y=m[3]?+m[3]:year;const d=new Date(y,month,+m[2]);if(month>=0&&d.getFullYear()===y&&d.getMonth()===month&&d.getDate()===+m[2])return{iso:localDate(d),matched:m[0]};}
 return null;
}
function parseTimeRange(text){
 const s=String(text).replace(/[\u2013\u2014\u2212]/g,"-").replace(/\bto\b/gi,"-");
 const pattern=/\b(\d{1,2})(?::(\d{2}))\s*(AM|PM|A|P)?\s*-\s*(\d{1,2})(?::(\d{2}))\s*(AM|PM|A|P)?\b/i;
 const m=s.match(pattern);if(!m)return null;
 let a=m[3]?m[3].toUpperCase():"",b=m[6]?m[6].toUpperCase():"";
 const normalizeSuffix=x=>x==="A"?"AM":x==="P"?"PM":x;
 a=normalizeSuffix(a);b=normalizeSuffix(b);
 // Missing AM/PM is ambiguous (8:00 - 4:00 PM could mean 8 AM - 4 PM).
 // Do not create a misleading event without a clear time range.
 if(!a||!b)return null;
 const conv=(hour,min,suffix)=>{
  let h=+hour,minute=+min;
  if(h<1||h>12||minute>59)return null;
  return pad((h%12)+(suffix==="PM"?12:0))+":"+pad(minute);
 };
 const start=conv(m[1],m[2],a),end=conv(m[4],m[5],b);
 return start&&end?{startTime:start,endTime:end,matched:m[0]}:null;
}
function parseImportedText(raw,domain,year,month){return window.CommandImportParser.parseText(raw,domain,year,month);}
function create({getEvents,updateEvents,getSchedulePrefs,setSchedulePrefs,showSheet,closeSheet,toast,openSchedule}){
 const UI_PREFS_KEY="command.schedule.ui.v1";
 function readUiPrefs(){
  try{
   const raw=JSON.parse(localStorage.getItem(UI_PREFS_KEY)||"{}");
   if(!raw||typeof raw!=="object"||Array.isArray(raw))return {};
   return raw;
  }catch{return {};}
 }
 const storedUi=readUiPrefs();
 const savedDomain=["work","school","personal","all"].includes(storedUi.domain)?storedUi.domain:"work";
 const savedMode=["week","month","day","scheduled"].includes(storedUi.mode)?storedUi.mode:"week";
 const safeMode=savedDomain==="work"&&savedMode==="day"||savedDomain!=="work"&&savedMode==="scheduled"?"week":savedMode;
 const ui={domain:savedDomain,mode:safeMode,periodMode:storedUi.periodMode==="work"?"work":"pay",selected:localDate(new Date()),workingImport:null};
 const rememberUi=()=>{
  try{localStorage.setItem(UI_PREFS_KEY,JSON.stringify({domain:ui.domain,mode:ui.mode,periodMode:ui.periodMode}));}
  catch(error){console.warn("Schedule view preference was not saved.",error);}
 };
 const events=()=>getEvents()||[];
 const usualWorkdays=()=>getSchedulePrefs?.()?.usualWorkdays||[5,6,0,1,2];
 const workWeekOrder=[5,6,0,1,2,3,4];
 const workweekText=()=>{
   const usual=usualWorkdays();
   if([5,6,0,1,2].every(n=>usual.includes(n))&&usual.length===5)return "Fri–Tue";
   return workWeekOrder.filter(n=>usual.includes(n)).map(n=>DAYS[n]).join(", ");
 };
 const sortedDraft=rows=>(rows||[]).sort((a,b)=>String(a.date||"9999-99-99").localeCompare(String(b.date||"9999-99-99"))||String(a.startTime||"").localeCompare(String(b.startTime||"")));
 const filter=e=>ui.domain==="all"||e.domain===ui.domain;
 const selectedEvents=(iso)=>events().filter(e=>filter(e)&&visibleOnDate(e,iso)).sort((a,b)=>(a.allDay?"":a.startTime).localeCompare(b.allDay?"":b.startTime));
 const dateEvents=(iso,domain)=>events().filter(e=>(!domain||e.domain===domain)&&visibleOnDate(e,iso)).sort((a,b)=>a.startTime.localeCompare(b.startTime));
 const period=()=>timekeeping.period(ui.selected,ui.periodMode);
 const periodEvents=()=>period().days.flatMap(date=>dateEvents(date,"work").map(e=>({...e,occurrenceDate:date})));
 const duration=e=>timekeeping.minutesLabel(timekeeping.shiftTotals(e).scheduled);
 const adjusted=e=>timekeeping.minutesLabel(timekeeping.shiftTotals(e).adjusted);
 const breakDisplay=e=>timekeeping.shiftTotals(e).breaks+"m";
 function timeSummary(t){
  return '<div class="schedule-time-summary"><div><strong>'+timekeeping.minutesLabel(t.scheduled)+'</strong><span>Scheduled</span></div>'+
    '<div><strong>−'+timekeeping.minutesLabel(t.breaks)+'</strong><span>Breaks</span></div>'+
    '<div><strong>'+timekeeping.minutesLabel(t.adjusted)+'</strong><span>Adjusted</span></div></div>';
 }
 function breakFields(e,suffix){
  const name=k=>k+(suffix!==""?"-"+suffix:"");
  const m=timekeeping.validOverride(e.breakMinutes);
  const auto=timekeeping.autoBreakMinutes(timekeeping.scheduledMinutes(e));
  return '<div class="schedule-break-field"><label>Break deduction</label><div class="schedule-break-inputs">'+
    '<select class="schedule-break-mode" name="'+name("breakMode")+'"><option value="auto" '+(m===null?"selected":"")+'>Automatic ('+auto+' min)</option>'+
    '<option value="manual" '+(m!==null?"selected":"")+'>Manual</option></select>'+
    '<div class="schedule-break-manual" '+(m===null?"hidden":"")+'><input type="number" min="0" max="1440" step="1" inputmode="numeric" name="'+name("breakMinutes")+'" value="'+(m===null?"":m)+'" aria-label="Manual break minutes"><span>min</span></div></div>'+
    '<small>Auto: 0 min under 6h; 15 min from 6h to under 8h; 30 min at 8h or more.</small></div>';
 }
 function breakValue(values,suffix,entry){
  const name=k=>k+(suffix!==""?"-"+suffix:"");
  if(values.get(name("breakMode"))!=="manual")return null;
  const input=String(values.get(name("breakMinutes"))??"").trim();
  if(!input)throw new Error("Enter manual break minutes, or switch to Automatic.");
  const amount=Number(input),duration=timekeeping.scheduledMinutes(entry);
  if(!Number.isInteger(amount)||amount<0||amount>1440)throw new Error("Break must be a whole number of minutes between 0 and 1440.");
  if(duration!=null&&amount>duration)throw new Error("Break cannot exceed the scheduled shift length.");
  return amount;
 }
 function periodHeader(p){
  return labelDate(p.start)+' – '+labelDate(p.end);
 }
 function periodSelector(){
   return '<div class="schedule-period-switch" role="group" aria-label="Hours grouping">'+
     '<button type="button" class="'+(ui.periodMode==="pay"?"active":"")+'" data-action="schedule-period" data-period="pay">Pay Week</button>'+
     '<button type="button" class="'+(ui.periodMode==="work"?"active":"")+'" data-action="schedule-period" data-period="work">Work Week</button></div>';
 }
 function workPeriodSummary(){
   const p=ui.mode==="scheduled"?timekeeping.period(localDate(new Date()),ui.periodMode):period();
   const items=p.days.flatMap(date=>dateEvents(date,"work").map(e=>({...e,occurrenceDate:date})));
   const totals=timekeeping.aggregate(items);
   return '<section class="schedule-period-block">'+(ui.mode==="scheduled"?"":periodSelector())+
     '<div class="schedule-period-caption"><strong>'+esc(periodHeader(p))+'</strong></div>'+
     timeSummary(totals)+'</section>';
 }
 function workShiftRow(e,date){
  return '<button class="schedule-compact-shift'+(ui.mode==="week"&&date===ui.selected?" is-selected-date":"")+zoneStyle(e)+'" data-action="schedule-edit" data-id="'+esc(e.id)+'"><span class="schedule-compact-day">'+esc(labelDate(date))+'</span><span class="schedule-compact-main"><strong>'+esc(fmtTime(e))+'</strong><small>'+esc(workMeta(e)||"Work shift")+'</small></span><strong class="schedule-compact-hours" title="Full scheduled duration">'+esc(duration(e))+'</strong></button>';
 }
 function workShiftList(){
 const days=daysForView().map(localDate),count=days.reduce((n,d)=>n+dateEvents(d,"work").length,0);
 const rows=days.map(date=>{
  const items=dateEvents(date,"work");
  if(!items.length)return ui.mode==="week"?'<div class="schedule-compact-off'+(date===ui.selected?" is-selected-date":"")+'"><span>'+esc(labelDate(date))+'</span><small>No shift saved</small></div>':"";
  return items.map(e=>workShiftRow(e,date)).join("");
 }).join("");
 return '<section class="section schedule-agenda schedule-work-list"><div class="section-head"><h2>Shifts</h2><span class="muted">'+count+' scheduled</span></div>'+
  (count?'<div class="schedule-compact-list">'+rows+'</div>':'<div class="empty"><strong>No shifts saved here</strong><p>Import or add your work schedule.</p></div>')+'</section>';
}

 function scheduledView(){
  // One continuous, nonfragmented calendar from the CURRENT pay/work week
  // through the last saved future shift. Do not render a card per week.
  const todayIso=localDate(new Date());
  const first=timekeeping.period(todayIso,ui.periodMode).start;
  const startDate=fromDate(first);
  const future=[];
  const recurringHorizon=localDate(shiftDate(startDate,7*12-1));
  let boundedRecurrence=false;
  for(const e of events()){
    if(e.domain!=="work"||!fromDate(e.date))continue;
    if(e.repeat!=="weekly"){
      if(e.date>=first)future.push({event:e,date:e.date});
      continue;
    }
    if(!e.weekdays?.length)continue;
    // Open-ended repeating shifts cannot all be displayed. Include the
    // next twelve pay/work weeks, alongside every dated one-off future shift.
    const firstOccurrence=fromDate(e.date>first?e.date:first);
    const lastOccurrence=fromDate(e.until&&e.until<recurringHorizon?e.until:recurringHorizon);
    if(!firstOccurrence||!lastOccurrence)continue;
    if(!e.until||e.until>recurringHorizon)boundedRecurrence=true;
    for(let day=firstOccurrence;day<=lastOccurrence;day=shiftDate(day,1)){
      const date=localDate(day);
      if(visibleOnDate(e,date))future.push({event:e,date});
    }
  }
  future.sort((a,b)=>a.date.localeCompare(b.date)||String(a.event.startTime||"").localeCompare(String(b.event.startTime||"")));
  const lastShift=future.length?future[future.length-1].date:first;
  // Include every intervening full week so the grid remains chronological.
  const finalWeek=timekeeping.period(lastShift,ui.periodMode);
  const last=finalWeek.end;
  const numberOfDays=Math.round((fromDate(last)-startDate)/86400000)+1;
  const days=Array.from({length:numberOfDays},(_,i)=>localDate(shiftDate(startDate,i)));
  const shiftsByDay=new Map();
  for(const occurrence of future){
    if(!shiftsByDay.has(occurrence.date))shiftsByDay.set(occurrence.date,0);
    shiftsByDay.set(occurrence.date,shiftsByDay.get(occurrence.date)+1);
  }
  const labels=days.slice(0,7).map(date=>'<span>'+DAYS[fromDate(date).getDay()].charAt(0)+'</span>').join("");
  const cells=days.map(date=>{
    const count=shiftsByDay.get(date)||0,d=fromDate(date),selected=date===todayIso;
    const shiftedMonth=d.getDate()===1&&date!==first;
    return '<button class="schedule-date'+(selected?' selected':'')+'" data-action="schedule-select" data-date="'+date+'" aria-label="'+esc(fullDate(date))+', '+count+' shift'+(count===1?'':'s')+'">'+
      '<span>'+d.getDate()+'</span>'+(count?'<span class="schedule-dots"><i class="work"></i></span>':'')+
      (shiftedMonth?'<small class="schedule-month-boundary">'+d.toLocaleDateString(undefined,{month:"short"})+'</small>':'')+'</button>';
  }).join("");
  const range=labelDate(first)+' – '+labelDate(last);
  const calendar='<div class="schedule-calendar schedule-scheduled-calendar">'+
    '<div class="schedule-scheduled-title"><strong>'+esc(range)+'</strong><span>'+Math.ceil(days.length/7)+' week'+(days.length===7?'':'s')+'</span></div>'+
    '<div class="schedule-cal-head">'+labels+'</div><div class="schedule-cal-grid scheduled">'+cells+'</div></div>';
  const shiftList='<div class="schedule-compact-list">'+future.map(({event,date})=>workShiftRow(event,date)).join("")+'</div>';
  const empty='<div class="empty"><strong>No shifts saved for the current week or later</strong><p>Import a schedule or add a work shift.</p></div>';
  return '<section class="schedule-scheduled-view"><div class="section-head"><h2>Scheduled</h2><span class="muted">'+future.length+' shift'+(future.length===1?'':'s')+'</span></div>'+
    periodSelector()+calendar+
    '<div class="schedule-scheduled-agenda"><div class="section-head"><h2>Shifts</h2><span class="muted">'+future.length+' scheduled</span></div>'+
    (future.length?shiftList:empty)+'</div>'+
    (boundedRecurrence?'<p class="schedule-hint">Recurring shifts are shown for the next 12 weeks.</p>':'')+
    '</section>';
 }
function homeWorkShifts(){
 const now=new Date(),todayIso=localDate(now),list=[];
 // A shift remains on Home for its entire start date, including after clock-out.
 // Overnight shifts follow the date they started; no fabricated end date.
 for(let offset=0;offset<366&&list.length<3;offset++){
  const date=localDate(shiftDate(now,offset));
  for(const e of dateEvents(date,"work")){
   list.push({...e,occurrenceDate:date});
   if(list.length===3)break;
  }
 }
 return '<section class="section schedule-next-shifts"><div class="section-head"><h2>Next shifts</h2><button class="subtle-link" data-action="schedule-jump" data-domain="work">Schedule</button></div>'+
 (list.length?'<div class="schedule-next-list">'+list.map(e=>'<button class="schedule-next-row'+zoneStyle(e)+'" data-action="schedule-jump" data-domain="work" data-date="'+esc(e.occurrenceDate)+'"><span class="schedule-next-date">'+(e.occurrenceDate===todayIso?'Today':esc(labelDate(e.occurrenceDate)))+'</span><strong class="schedule-next-time">'+esc(fmtTime(e))+'</strong><small class="schedule-next-meta">'+esc(workMeta(e)||"Work")+'</small>'+ic("chevron-right","tiny")+'</button>').join("")+'</div>':'<div class="schedule-next-empty">No upcoming work shifts saved.</div>')+'</section>';
}
function nextEvent(domain){
   const now=new Date(),day0=localDate(now);
   for(let i=0;i<365;i++){const day=localDate(shiftDate(now,i));const possible=dateEvents(day,domain).filter(e=>i!==0||e.allDay||!e.endTime||(day+"T"+e.endTime)>=day0+"T"+pad(now.getHours())+":"+pad(now.getMinutes()));if(possible.length)return{...possible[0],occurrenceDate:day};}
   return null;
 }
 function homeSummary(){
   const upcoming=["school","personal"].map(domain=>({domain,event:nextEvent(domain)})).filter(item=>item.event);
   if(!upcoming.length)return "";
   return '<section class="section"><div class="section-head"><h2>Coming up</h2><button class="subtle-link" data-action="schedule-jump" data-domain="'+upcoming[0].domain+'">Calendar '+ic("arrow","tiny")+'</button></div><div class="schedule-home-grid">'+upcoming.map(({domain,event})=>
    '<button class="schedule-home-item" data-action="schedule-jump" data-domain="'+domain+'"><span class="schedule-tag '+domain+'">'+(domain==="school"?"School":"Personal")+'</span><span class="schedule-home-heading">'+(domain==="school"?"Next class":"Next plan")+'</span><span class="schedule-home-primary">'+esc(labelDate(event.occurrenceDate))+'</span><span class="schedule-home-secondary">'+esc(fmtTime(event)+(event.location?" · "+event.location:""))+'</span></button>'
   ).join("")+'</div></section>';
 }
 const heading=()=>{
   const date=fromDate(ui.selected);
   if(ui.mode==="week"){
     const visible=daysForView();
     return labelDate(localDate(visible[0]))+" – "+labelDate(localDate(visible[visible.length-1]));
   }
   return date.toLocaleDateString(undefined,ui.mode==="month"?{month:"long",year:"numeric"}:{weekday:"long",month:"long",day:"numeric"});
 };
 function daysForView(){
   const selected=fromDate(ui.selected);
   if(ui.mode==="day")return[selected];
   if(ui.mode==="week"){
     // Pay Week is Sunday-Saturday; Work Week is Friday-Thursday.
     // The active period determines the visible week and shift list, not just totals.
     if(ui.domain==="work")return period().days.map(fromDate);
     const start=shiftDate(selected,-selected.getDay());
     return Array.from({length:7},(_,i)=>shiftDate(start,i));
   }
   const first=new Date(selected.getFullYear(),selected.getMonth(),1);
   const start=shiftDate(first,-first.getDay());
   const last=new Date(selected.getFullYear(),selected.getMonth()+1,0);
   const total=Math.ceil((last.getDate()+first.getDay())/7)*7;
   return Array.from({length:total},(_,i)=>shiftDate(start,i));
 }
 function calendar(){
  const days=daysForView();
  let grid="";
  if(ui.mode!=="day"){
    grid='<div class="schedule-cal-head">'+(ui.mode==="week"&&ui.domain==="work"?days.map(d=>DAYS[d.getDay()].charAt(0)):["S","M","T","W","T","F","S"]).map(v=>'<span>'+v+'</span>').join("")+'</div><div class="schedule-cal-grid '+ui.mode+'">'+days.map(d=>{
       const iso=localDate(d),matches=selectedEvents(iso),active=iso===ui.selected,other=d.getMonth()!==fromDate(ui.selected).getMonth();
       let dots="";
       if(matches.length)dots='<span class="schedule-dots">'+[...new Set(matches.map(e=>e.domain))].slice(0,3).map(domain=>'<i class="'+domain+'"></i>').join("")+'</span>';
       return '<button class="schedule-date '+(active?"selected ":"")+(other&&ui.mode==="month"?"outside":"")+'" data-action="schedule-select" data-date="'+iso+'" aria-label="'+esc(fullDate(iso))+', '+matches.length+' events"><span>'+d.getDate()+'</span>'+dots+'</button>';
    }).join("")+'</div>';
  }
  return '<div class="schedule-calendar"><div class="schedule-calendar-top"><button class="icon-button" data-action="schedule-prev" aria-label="Previous '+ui.mode+'">'+ic("chevron-left")+'</button><strong>'+esc(heading())+'</strong><div class="schedule-calendar-controls"><button class="today-button" data-action="schedule-today">Today</button><button class="icon-button" data-action="schedule-next" aria-label="Next '+ui.mode+'">'+ic("chevron-right")+'</button></div></div>'+grid+'</div>';
 }
 function eventRows(){
  const selected=selectedEvents(ui.selected);
  return '<section class="section schedule-agenda"><div class="section-head"><h2>'+esc(fullDate(ui.selected))+'</h2><span class="muted">'+selected.length+' event'+(selected.length===1?"":"s")+'</span></div>'+
   (selected.length?'<div class="schedule-event-list">'+selected.map(e=>'<button class="schedule-event '+e.domain+zoneStyle(e)+'" data-action="schedule-edit" data-id="'+esc(e.id)+'"><span class="schedule-event-line"></span><span class="schedule-event-body"><span class="schedule-event-title">'+esc(e.title)+'</span><span class="schedule-event-time">'+esc(fmtTime(e)+(e.domain==="work"?(workMeta(e)?" · "+workMeta(e):""):(e.location?" · "+e.location:"")))+'</span></span>'+ic("chevron-right")+'</button>').join("")+'</div>':
   '<div class="empty"><strong>No '+(ui.domain==="all"?"events":DOMAINS[ui.domain].label.toLowerCase()+" events")+' scheduled</strong><p>Add an event or import a schedule.</p></div>')+'</section>';
 }
 function render(){
 const modes=ui.domain==="work"?[["week","Week"],["scheduled","Scheduled"],["month","Month"]]:[["day","Day"],["week","Week"],["month","Month"]];
 return '<div class="schedule-domain-picker" role="group" aria-label="Calendar category">'+["work","school","personal","all"].map(d=>'<button data-action="schedule-domain" data-domain="'+d+'" class="'+(ui.domain===d?"active":"")+'">'+(d==="all"?"All":DOMAINS[d].label)+'</button>').join("")+'</div>'+
 '<div class="schedule-view-bar"><div class="schedule-view-picker" role="group" aria-label="Calendar view">'+modes.map(([mode,label])=>'<button data-action="schedule-mode" data-mode="'+mode+'" class="'+(ui.mode===mode?"active":"")+'">'+label+'</button>').join("")+'</div><div class="schedule-view-actions"><button class="button secondary" data-action="schedule-import">'+ic("upload")+' Import</button><button class="button" data-action="schedule-add">'+ic("plus")+' Add</button></div></div>'+
 (ui.domain==="work"&&ui.mode==="scheduled"?scheduledView():calendar()+(ui.domain==="work"?workShiftList():eventRows()))+
 (ui.domain==="work"?workPeriodSummary()+'<div class="schedule-workweek-note"><span>Usual workdays: <strong>'+esc(workweekText())+'</strong></span><button type="button" data-action="schedule-workweek">Edit</button></div>':"")+
 (ui.domain==="school"?'<p class="schedule-hint">Use Repeat weekly for recurring classes.</p>':"");
}
function eventForm(item={}){
  const domain=item.domain|| (ui.domain==="all"?"personal":ui.domain);
  const date=item.date||ui.selected;
  const val=(x)=>esc(item[x]??"");
  const title=item.id?(domain==="work"?"Edit shift":"Edit event"):(domain==="work"?"Add shift":"New event");
  showSheet('<div class="sheet-head"><h2 class="sheet-title">'+title+'</h2><button class="icon-button" data-action="close-modal" aria-label="Close">'+ic("x")+'</button></div>'+
   '<form id="schedule-event-form" data-id="'+val("id")+'"><div class="field"><label for="ev-title">Title</label><input id="ev-title" required name="title" value="'+val("title")+'" placeholder="Work shift, Biology lab, appointment"></div>'+
   '<div class="form-grid"><div class="field"><label for="ev-domain">Calendar</label><select id="ev-domain" name="domain">'+Object.keys(DOMAINS).map(d=>'<option value="'+d+'" '+(domain===d?"selected":"")+'>'+DOMAINS[d].label+'</option>').join("")+'</select></div><div class="field"><label for="ev-date">Date</label><input id="ev-date" type="date" required name="date" value="'+esc(date)+'"></div></div>'+
   '<div class="form-grid"><div class="field"><label for="ev-start">Start</label><input id="ev-start" type="time" name="startTime" value="'+val("startTime")+'"></div><div class="field"><label for="ev-end">End</label><input id="ev-end" type="time" name="endTime" value="'+val("endTime")+'"></div></div>'+
   '<div class="field"><label class="checkbox-label"><input type="checkbox" name="allDay" '+(item.allDay?"checked":"")+'> All day (no times)</label></div>'+
   '<div id="event-work-fields" '+(domain==="work"?"":"hidden")+'>'+workFields(item,"")+'</div>'+ 
   '<div class="field event-general-location" '+(domain==="work"?"hidden":"")+'><label for="ev-location">Location (optional)</label><input id="ev-location" name="generalLocation" value="'+val("location")+'"></div>'+
   '<div id="event-break-fields" '+(domain==="work"?"":"hidden")+'>'+breakFields(item,"")+'</div>'+
    '<div class="field"><label for="ev-notes">Notes (optional)</label><textarea id="ev-notes" name="notes" rows="2">'+esc(item.notes||"")+'</textarea></div>'+
   '<div class="field"><label for="ev-repeat">Repeat</label><select id="ev-repeat" name="repeat"><option value="none" '+(item.repeat!=="weekly"?"selected":"")+'>Does not repeat</option><option value="weekly" '+(item.repeat==="weekly"?"selected":"")+'>Every week</option></select></div>'+
   '<div class="schedule-repeat-options" id="schedule-repeat-options" '+(item.repeat==="weekly"?"":"hidden")+'><div class="field"><label>On these days</label><div class="weekday-row">'+DAYS.map((d,i)=>'<label class="weekday-check"><input type="checkbox" name="weekday" value="'+i+'" '+((item.weekdays||[fromDate(date)?.getDay()]).includes(i)?"checked":"")+'><span>'+d+'</span></label>').join("")+'</div></div>'+
   '<div class="field"><label for="ev-until">Repeat until (optional)</label><input id="ev-until" type="date" name="until" value="'+val("until")+'"></div><p class="schedule-hint">Editing or deleting a repeating event changes the whole series.</p></div>'+
   '<div class="sheet-actions">'+(item.id?'<button type="button" class="button danger" data-action="schedule-delete" data-id="'+val("id")+'">'+ic("trash")+' Delete</button>':'<span></span>')+'<button class="button" type="submit">'+ic("check")+' Save</button></div></form>');
 }
 function workweekForm(){
  const selected=usualWorkdays();
  showSheet('<div class="sheet-head"><h2 class="sheet-title">Usual workdays</h2><button class="icon-button" data-action="close-modal" aria-label="Close">'+ic("x")+'</button></div>'+
    '<p class="schedule-hint">These days are preferences only. Screenshot imports require a visible day and shift time.</p>'+
    '<form id="schedule-workweek-form"><div class="schedule-weekday-prefs">'+workWeekOrder.map(d=>'<label class="schedule-workday-option"><input type="checkbox" name="usualDay" value="'+d+'" '+(selected.includes(d)?"checked":"")+'><span>'+["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d]+'</span></label>').join("")+'</div>'+
    '<div class="sheet-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button" type="submit">'+ic("check")+' Save days</button></div></form>');
 }
 function importForm(){
  const domain=ui.domain==="all"?"work":ui.domain;
  ui.workingImport={domain,rows:[],raw:"",ocrRows:[]};
  showSheet('<div class="sheet-head"><h2 class="sheet-title">Import schedule</h2><button class="icon-button" data-action="close-modal" aria-label="Close">'+ic("x")+'</button></div>'+
    '<div class="field"><label for="import-domain">Calendar</label><select id="import-domain">'+Object.keys(DOMAINS).map(d=>'<option value="'+d+'" '+(domain===d?"selected":"")+'>'+DOMAINS[d].label+'</option>').join("")+'</select></div>'+
    '<div class="field"><label for="schedule-image-input">Schedule screenshot</label><input type="file" id="schedule-image-input" accept="image/*" multiple></div>'+
    (domain==="work"?'<div class="schedule-workweek-import"><span>Screenshot imports only use dates and times visible in the image.</span></div>':"")+
    '<p id="schedule-ocr-status" class="schedule-hint" role="status">Choose a screenshot. Command will propose shifts for you to review.</p>'+
    '<details class="schedule-import-diagnostics" id="schedule-diagnostics" hidden><summary>What did Command read?</summary>'+
    '<pre id="schedule-diagnostics-text"></pre><button type="button" class="button secondary" data-action="schedule-copy-diagnostics">Copy diagnostics</button>'+
    '<p class="schedule-hint">Counts only. No screenshot images or full OCR text are included.</p></details>'+
    '<div id="schedule-import-results" class="schedule-import-results"></div>'+
    '<details class="schedule-import-advanced"><summary>Other import options</summary><div class="schedule-import-advanced-content">'+
      '<div class="field"><label for="schedule-month">Schedule month</label><input id="schedule-month" type="month" value="'+esc(ui.selected.slice(0,7))+'"></div>'+
      '<button class="button secondary" data-action="schedule-ocr" type="button">'+ic("upload")+' Read screenshot again</button>'+
      '<div class="field"><label for="schedule-raw-text">Copied or extracted schedule text</label><textarea id="schedule-raw-text" rows="5" placeholder="Nov 6 2:45 PM-1:00 AM&#10;Nov 7 1:30 PM-8:30 PM"></textarea></div>'+
      '<button class="button secondary" data-action="schedule-parse" type="button">Build schedule from text</button>'+
      '<p class="schedule-hint">This text is only for troubleshooting. It is never added to your calendar as notes.</p>'+
    '</div></details>');
 }
 function importPreview(){
  const draft=ui.workingImport;if(!draft)return;
  const found=sortedDraft(draft.rows), target=document.querySelector("#schedule-import-results");if(!target)return;
  const existing=new Set(events().map(e=>[e.domain,e.date,e.startTime,e.endTime].join("|")));
  if(draft.openReviewId===undefined){
    const notDuplicate=row=>!existing.has([row.domain,row.date,row.startTime,row.endTime].join("|"));
    const needsAttention=row=>!row.reviewed&&(row.estimatedDate||row.dateConfidence==="low"||!row.startTime||!row.endTime||row._include===false);
    draft.openReviewId=(found.find(row=>notDuplicate(row)&&needsAttention(row))||found.find(notDuplicate)||found[0])?.id||null;
  }
  const missingDates=found.filter(row=>!row.date).length,dated=found.length-missingDates;
  target.innerHTML=(found.length?'<div class="section-head schedule-review-heading"><h2>Proposed schedule</h2><span class="muted">'+dated+' dated'+(missingDates?' · '+missingDates+' need date'+(missingDates===1?'':'s'):'')+'</span></div>'+
    '<p class="schedule-hint">Confirm the schedule before saving. For a shift missing its date, tap Edit and enter the date, then check its box.</p>'+
    '<form id="schedule-import-form"><div class="schedule-import-preview">'+found.map((row,i)=>{
      const duplicate=existing.has([row.domain,row.date,row.startTime,row.endTime].join("|"));
      const confidence=(!row.startTime||!row.endTime)?"low":(row.dateConfidence|| (row.estimatedDate?"low":"medium"));
      const level=typeof confidence==="string"?confidence:"medium";
      const confText=row.reviewed?"Reviewed":(level==="high"?"High confidence":level==="medium"?"Medium confidence":"Low confidence");
      const needsEdit=!row.date||!row.startTime||!row.endTime;
      const opened=row.id===draft.openReviewId;
      const reason=row.confidenceReason||(!row.startTime||!row.endTime?"Times could not be read":"Date and times found");
      // When a fallback recovers a date, don't tell the user that date is
      // missing. Unconfirmed dates still require explicit review.
      const detail=row.date&&/Date missing from screenshot/i.test(reason)?
        "Date needs confirmation against screenshot":reason;
      const status=(!row.startTime||!row.endTime)?"Times need review":fmtTime(row);
      const totals=timekeeping.shiftTotals(row);
      const hours=totals.scheduled!=null?timekeeping.minutesLabel(totals.scheduled)+" scheduled · "+totals.breaks+"m break · "+timekeeping.minutesLabel(totals.adjusted)+" adjusted":"Hours need review";
      const detailHtml=(row.domain==="work"?workFields(row,i):
        '<div class="field"><label>Location</label><input name="location-'+i+'" value="'+esc(row.location)+'"></div>');
      return '<div class="schedule-proposed-row" data-review-row="'+i+'">'+
        '<div class="schedule-proposed-top"><label class="schedule-proposed-check"><input type="checkbox" name="include-'+i+'" '+(duplicate||row._include===false||needsEdit?"":"checked")+(needsEdit?" disabled":"")+' aria-label="Include shift '+(i+1)+'">'+
          '<span class="schedule-proposed-main"><strong>'+esc(row.date?labelDate(row.date):"Date needed")+'</strong>'+
            '<span>'+esc(status)+'</span>'+
            '<small class="schedule-import-hours">'+esc(hours)+'</small>'+
            '<small class="schedule-work-summary'+zoneStyle(row)+'">'+esc(row.domain==="work"?workMeta(row):displayLocation(row))+'</small>'+
            '<small class="schedule-confidence confidence-'+(row.reviewed?"reviewed":level)+'" title="'+esc(detail)+'">'+confText+(row.reviewed||level==="high"?"":" · "+esc(detail))+'</small>'+
          '</span></label>'+
          '<button type="button" class="schedule-row-edit" data-action="schedule-review-toggle" data-index="'+i+'" aria-expanded="'+(opened?"true":"false")+'">'+(opened?"Close":"Edit")+'</button></div>'+
        (duplicate?'<div class="schedule-duplicate-note">Already saved — unchecked</div>':"")+
        '<div class="schedule-row-editor" id="schedule-review-'+i+'" '+(opened?"":"hidden")+'>'+
          '<div class="field"><label>Title</label><input name="title-'+i+'" value="'+esc(row.title)+'"></div>'+
          '<div class="form-grid"><div class="field"><label>Date</label><input type="date" name="date-'+i+'" value="'+esc(row.date)+'"></div>'+
          '<div class="field"><label>Start</label><input type="time" name="start-'+i+'" value="'+esc(row.startTime)+'"></div></div>'+
          '<div class="form-grid"><div class="field"><label>End</label><input type="time" name="end-'+i+'" value="'+esc(row.endTime)+'"></div></div>'+
          detailHtml+
          (row.domain==="work"?breakFields(row,i):"")+
          '<div class="field"><label>Notes</label><input name="notes-'+i+'" value="'+esc(row.notes)+'"></div>'+
          '<button type="button" class="button secondary" data-action="schedule-review-done" data-index="'+i+'">Done editing</button>'+
        '</div></div>';
    }).join("")+'</div><div class="schedule-import-actions"><button class="button" type="submit">'+ic("check")+' Save selected shifts</button>'+
      '<button class="button secondary" type="button" data-action="schedule-add-review">'+ic("plus")+' Add shift</button></div></form>':
      '<div class="schedule-review-empty"><strong>No shifts detected yet.</strong><p>Try another screenshot, or open Other import options to paste the schedule.</p>'+
      '<button class="button secondary" type="button" data-action="schedule-add-review">'+ic("plus")+' Add a shift</button></div>');
 }
 function preserveReviewEdits(){
  const draft=ui.workingImport,form=document.querySelector("#schedule-import-form");
  if(!draft||!form)return;
  const v=new FormData(form);
  draft.rows=draft.rows.map((row,i)=>({...row,
    date:parseIso(v.get("date-"+i))||"",
    title:String(v.get("title-"+i)||row.title).trim(),
    startTime:String(v.get("start-"+i)||""),
    endTime:String(v.get("end-"+i)||""),
    location:String(v.get("location-"+i)||"").trim(),
    park:String(v.get("park-"+i)||row.park||"IOA"),
    assignment:String(v.get("assignment-"+i)||""),
    zoneColor:String(v.get("zoneColor-"+i)||""),
    notes:String(v.get("notes-"+i)||"").trim(),
    breakMinutes:v.get("breakMode-"+i)==="manual"?timekeeping.validOverride(v.get("breakMinutes-"+i)):null,
    _include:v.has("include-"+i)
  }));
 }
 function toggleRow(index,forceClose=false){
  const draft=ui.workingImport,original=draft?.rows[index];
  if(!draft||!original)return;
  preserveReviewEdits();
  const row=draft.rows[index];
  if(forceClose){
    const complete=!!(row.date&&row.startTime&&row.endTime);
    row.reviewed=complete;row.estimatedDate=!complete;
    if(complete){row.assignmentEstimated=false;row.locationEstimated=false;}
    const next=draft.rows.find((e,i)=>i!==index&&!e.reviewed&&
      (e.estimatedDate||e.dateConfidence==="low"||!e.startTime||!e.endTime||e._include===false));
    draft.openReviewId=next?.id||null;
  }else draft.openReviewId=draft.openReviewId===row.id?null:row.id;
  sortedDraft(draft.rows);
  importPreview();
  if(draft.openReviewId){
    const i=draft.rows.findIndex(e=>e.id===draft.openReviewId);
    document.querySelector("#schedule-review-"+i)?.scrollIntoView({block:"nearest",behavior:"instant"});
  }
 }
 function loadTesseract(){
  if(window.Tesseract&&typeof window.Tesseract.createWorker==="function")return Promise.resolve();
  if(window.__commandOcrPromise)return window.__commandOcrPromise;
  window.__commandOcrPromise=new Promise((resolve,reject)=>{
   const script=document.createElement("script");
   script.src="https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js";
   script.crossOrigin="anonymous";
   script.onload=()=>window.Tesseract?.createWorker?resolve():reject(new Error("OCR library did not initialize"));
   script.onerror=()=>reject(new Error("Could not load OCR. Try copying text from Photos instead."));
   document.head.appendChild(script);
  }).catch(err=>{window.__commandOcrPromise=null;throw err;});
  return window.__commandOcrPromise;
 }
 async function inspectTopOfScreenshot(file,worker){
  // A second, enlarged OCR pass can recover the first card when part
  // of the previous day is clipped or visually close to the month heading.
  if(typeof createImageBitmap!=="function")return null;
  let image;
  try{
    image=await createImageBitmap(file);
    const cropHeight=Math.min(image.height,Math.round(image.height*.59));
    const scale=Math.min(2.2,1800/image.width);
    const canvas=document.createElement("canvas");
    canvas.width=Math.round(image.width*scale);
    canvas.height=Math.round(cropHeight*scale);
    const ctx=canvas.getContext("2d");
    if(!ctx)return null;
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.filter="grayscale(100%) contrast(155%)";
    ctx.drawImage(image,0,0,image.width,cropHeight,0,0,canvas.width,canvas.height);
    return await worker.recognize(canvas,{}, {text:true,tsv:true});
  }catch(err){console.warn("Top-of-screenshot scan skipped",err);return null;}
  finally{image?.close?.();}
 }
 async function enhancedScreenshot(file,worker){
  if(typeof createImageBitmap!=="function")return null;
  let image;
  try{
   image=await createImageBitmap(file);
   const scale=Math.min(1.8,2050/image.width);
   if(scale<=1.02)return null;
   const canvas=document.createElement("canvas");
   canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
   const ctx=canvas.getContext("2d");if(!ctx)return null;
   ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.filter="grayscale(100%) contrast(150%)";
   ctx.drawImage(image,0,0,canvas.width,canvas.height);
   return await worker.recognize(canvas,{}, {text:true,tsv:true});
  }catch(error){console.warn("Enhanced screenshot read skipped",error);return null;}
  finally{image?.close?.();}
 }
 async function readScreenshots(){
  const input=document.querySelector("#schedule-image-input"),status=document.querySelector("#schedule-ocr-status"),
    raw=document.querySelector("#schedule-raw-text");
  const files=Array.from(input?.files||[]).filter(f=>f.type.startsWith("image/")).slice(0,5);
  if(!files.length){toast("Choose a screenshot first");return;}
  if(!status||!raw||ui.ocrBusy)return;
  ui.ocrBusy=true;
  const button=document.querySelector('[data-action="schedule-ocr"]');
  if(button)button.disabled=true;
  const activeDraft=ui.workingImport;
  let worker;
  try{
   status.textContent="Loading text reader…";await loadTesseract();
   worker=await window.Tesseract.createWorker("eng");
   const texts=[],detected=[],undated=[],diagnostics=[],cardCaptures=[],sourceContexts=[],observedTimes=[];
   const [yr,mo]=(document.querySelector("#schedule-month")?.value||ui.selected.slice(0,7)).split("-").map(Number);
   const domain=document.querySelector("#import-domain")?.value||"work";
   const parser=window.CommandImportParser;
   const extract=(result,sourceYear=yr,sourceMonth=mo)=>{
    const text=result?.data?.text||"";
    return [...parser.parseText(text,domain,sourceYear,sourceMonth),
      ...parser.parseTsv(result?.data?.tsv||"",text,domain,sourceYear,sourceMonth)];
   };
   const reconcile=rows=>parser.reconcileRows(rows,domain,usualWorkdays());
   for(let i=0;i<files.length;i++){
    status.textContent="Reading screenshot "+(i+1)+" of "+files.length+"…";
    // Source schedule uses distinct blue cards. Read each card and its own
    // date gutter, rather than merging unrelated dates across OCR passes.
    let cards=null;
    try{
      cards=await window.CommandScheduleCardOCR?.read(files[i],worker,yr,mo,domain,
        message=>{if(status)status.textContent="Image "+(i+1)+": "+message;});
    }catch(error){console.warn("Card-layout reader unavailable; trying generic OCR",error);}
    let fileYear=cards?.header?.year||yr,fileMonth=cards?.header?.month||mo;
    sourceContexts.push(cards?.header||{year:yr,month:mo,fromHeader:false,weekStart:""});
    if(cards?.recognized){
      cardCaptures.push(cards.rows);
      for(const row of cards.rows)row._ocrImageIndex=i;
      let dates=0,missing=0;
      for(const item of cards.rows){
        if(item._omitFromReview){missing++;continue;}
        if(item.date&&item.startTime&&item.endTime){detected.push(item);dates++;}
        else if(item.startTime&&item.endTime){missing++;}
      }
      diagnostics.push({image:i+1,method:"cards",cards:cards.rows.length,
        dated:dates,dateNeeded:missing,reviewOnly:cards.rows.filter(r=>r._include===false).length});
      // Finding colored rectangles is not the same as successfully reading
      // shifts. Only skip the generic reader when every card is complete.
      if(cards.header?.fromHeader&&cards.rows.length&&
         cards.rows.every(r=>r.date&&r.startTime&&r.endTime&&r.dateConfidence==="high")){
        const counts=new Map();
        for(const row of cards.rows){
          const key=row.startTime+"|"+row.endTime;
          counts.set(key,(counts.get(key)||0)+1);
        }
        observedTimes.push(counts);
        continue;
      }
      status.textContent="Checking unreadable shift times and dates on image "+(i+1)+"…";
    }
    // Card scanning uses a single-text-line mode for focused reads. Restore
    // automatic page segmentation before the full-screenshot fallback.
    try{await worker.setParameters?.({tessedit_pageseg_mode:"3"});}catch{}
    const primary=await worker.recognize(files[i],{}, {text:true,tsv:true});
    const original=primary.data?.text||"";
    texts.push(original);
    if(!cards?.header?.fromHeader){
      // A full screenshot OCR pass can still recover the clearly printed
      // month when the small header crop didn't. Use its MONTH only: a week
      // heading farther down may belong to a different visible section.
      const read=window.CommandScheduleCardOCR?.parseHeader(original,yr,mo);
      if(read?.fromHeader){
        fileYear=read.year;fileMonth=read.month;
        sourceContexts[sourceContexts.length-1]={...read,weekStart:""};
        for(const row of cards?.rows||[]){
          if(!row._ocrWeekday)continue;
          const label=row._ocrWeekday+"\n"+(row._ocrDayRead||"");
          const observed=window.CommandScheduleCardOCR.observedDay(label,fileYear,fileMonth);
          row.date=observed?.date||"";
          row.dateConfidence=observed?.confidence||"low";
          row.estimatedDate=!row.date;
          row._include=!!row.date&&row.dateConfidence==="high"&&!!row.startTime&&!!row.endTime;
          row.confidenceReason=observed?.reason||"Month recognized; verify shift day";
        }
      }
    }
    if(cards?.recognized){
      const cardRows=cards.rows,width=cardRows[0]?._ocrWidth||0;
      const recover=(result,scale)=>width&&result?.data?.tsv?
        window.CommandScheduleCardOCR.recoverCardTimesFromTsv(cardRows,result.data.tsv,width,scale):0;
      let spatial=recover(primary,1),enhancedRun=false,topRun=false;
      if(cardRows.some(r=>!r.startTime||!r.endTime)){
        status.textContent="Reading time lines inside shift cards on image "+(i+1)+"…";
        const enhanced=await enhancedScreenshot(files[i],worker);
        if(enhanced){
          enhancedRun=true;
          spatial+=recover(enhanced,Math.min(1.8,2050/width));
        }
      }
      if(cardRows.some(r=>!r.startTime||!r.endTime)){
        const top=await inspectTopOfScreenshot(files[i],worker);
        if(top){
          topRun=true;
          spatial+=recover(top,Math.min(2.2,1800/width));
        }
      }
      const signatures=new Map();
      for(const row of cardRows.filter(r=>r.startTime&&r.endTime)){
        const key=row.startTime+"|"+row.endTime;
        signatures.set(key,(signatures.get(key)||0)+1);
      }
      observedTimes.push(signatures);
      const stat=diagnostics.find(d=>d.image===i+1&&d.method==="cards");
      if(stat){
        stat.dated=cardRows.filter(r=>r.date&&r.startTime&&r.endTime&&!r._omitFromReview).length;
        stat.dateNeeded=cardRows.filter(r=>(!r.date||!r.startTime||!r.endTime)&&!r._omitFromReview).length;
        stat.reviewOnly=cardRows.filter(r=>r._include===false).length;
        stat.unreadable=cardRows.filter(r=>!r.startTime||!r.endTime).length;
        stat.spatialRecovered=spatial;
      }
      // A date/time pairing from free-floating page text is not a shift:
      // the only trusted records here are the actual shift-card regions.
      continue;
    }
    const primaryTimes=parser.timeOnlyRows(original,domain);
    // The strongest OCR pass determines the expected time count for each
    // time range. Never sum passes; they describe the SAME image.
    const bestTimes=new Map();
    const collectTimes=result=>{
      const perPass=new Map();
      for(const item of parser.timeOnlyRows(result?.data?.text||"",domain)){
        const key=item.startTime+"|"+item.endTime;
        if(!perPass.has(key))perPass.set(key,[]);
        perPass.get(key).push(item);
      }
      for(const [key,list] of perPass)if(list.length>(bestTimes.get(key)?.length||0))bestTimes.set(key,list);
    };
    collectTimes(primary);
    const candidates=extract(primary,fileYear,fileMonth);
    const initial=reconcile(candidates);
    let dated=initial,enhancedRun=false,topRun=false;
    // A screenshot can have several genuine shifts even if the first pass
    // recognizes only two times. Recheck short calendars unconditionally.
    if(initial.length<4||initial.length<primaryTimes.length){
      status.textContent="Checking calendar dates on screenshot "+(i+1)+"…";
      const enhanced=await enhancedScreenshot(files[i],worker);
      if(enhanced){
        enhancedRun=true;candidates.push(...extract(enhanced,fileYear,fileMonth));
        collectTimes(enhanced);
        texts.push(enhanced.data?.text||"");
        dated=reconcile(candidates);
      }
    }
    let visible=[...bestTimes.values()].flat();
    if(dated.length<visible.length){
      // Check the top of EVERY image, not just the first one.
      const top=await inspectTopOfScreenshot(files[i],worker);
      if(top){
        topRun=true;candidates.push(...extract(top,fileYear,fileMonth));
        collectTimes(top);texts.push(top.data?.text||"");
        dated=reconcile(candidates);
        visible=[...bestTimes.values()].flat();
      }
    }
    detected.push(...dated);
    // Count each observed time at most once per OCR method, and each
    // dated shift at most once by its exact date/time. This prevents a
    // fallback pass from manufacturing extra undated proposals.
    const usableCards=(cards?.rows||[]).filter(row=>row.startTime&&row.endTime&&!row._omitFromReview);
    const signatures=rows=>{
      const map=new Map();
      for(const row of rows){
        const key=row.startTime+"|"+row.endTime;
        if(!map.has(key))map.set(key,[]);
        map.get(key).push(row);
      }
      return map;
    };
    const cardTimes=signatures(usableCards);
    const allDated=[...dated,...usableCards.filter(row=>row.date)];
    const knownKeys=new Set();
    const knownCounts=new Map();
    for(const row of allDated){
      const unique=[row.domain,row.date,row.startTime,row.endTime].join("|");
      if(knownKeys.has(unique))continue;
      knownKeys.add(unique);
      const key=row.startTime+"|"+row.endTime;
      knownCounts.set(key,(knownCounts.get(key)||0)+1);
    }
    let missing=0;
    const perImageTimes=new Map();
    const timeKeys=new Set([...bestTimes.keys(),...cardTimes.keys()]);
    for(const key of timeKeys){
      const observed=Math.max(bestTimes.get(key)?.length||0,cardTimes.get(key)?.length||0);
      perImageTimes.set(key,observed);
      const needed=Math.max(0,observed-(knownCounts.get(key)||0));
      if(!needed)continue;
      const options=[
        ...(cardTimes.get(key)||[]).filter(row=>!row.date),
        ...(bestTimes.get(key)||[])
      ];
      for(const row of options.slice(0,needed)){undated.push(row);missing++;}
    }
    observedTimes.push(perImageTimes);
    const cardDiagnostic=diagnostics.find(x=>x.image===i+1&&x.method==="cards");
    if(cardDiagnostic){
      cardDiagnostic.fallback=true;
      cardDiagnostic.dated=knownKeys.size;
      cardDiagnostic.dateNeeded=missing;
      cardDiagnostic.unreadable=Math.max(0,cardDiagnostic.cards-knownKeys.size-missing);
    }
    diagnostics.push({
      image:i+1,primaryTimes:primaryTimes.length,firstDated:initial.length,
      enhanced:enhancedRun,top:topRun,visibleTimes:visible.length,
      dated:dated.length,dateNeeded:missing,reviewOnly:dated.filter(row=>row._include===false).length
    });
   }
   const draft=ui.workingImport;
   if(!draft||draft!==activeDraft)return;
   draft.domain=domain;
   draft.raw=texts.filter(Boolean).join("\n");
   raw.value=draft.raw;
   const correctedWeekRows=parser.stabilizeCardWeeks(cardCaptures);
   const corroboratedWeekRows=parser.resolveMissingCardDatesFromWeek(cardCaptures,sourceContexts);
   const cardEvidence=cardCaptures.flat().filter(r=>r.startTime&&r.endTime&&!r._omitFromReview);
   const selected=sourceContexts.find(h=>h.fromHeader)||{year:yr,month:mo};
   const checked=parser.verifyNeighboringMonth(
     [...detected,...cardEvidence.filter(r=>r.date)],selected.year,selected.month);
   draft.ocrRows=reconcile(checked.accepted);
   const cardRows=new Set(cardCaptures.flat());
   const allowedUnknowns=parser.reduceOverlappingCardUnknowns(cardCaptures);
   // No blank time-less proposals: they cannot be saved and don't help the
   // user. Keep only recognized time ranges that actually need date review.
   let unresolved=[...undated,...cardEvidence.filter(r=>!r.date),...checked.rejected]
     .filter(row=>row.startTime&&row.endTime&&(!cardRows.has(row)||allowedUnknowns.has(row)));
   // Prefer the dated, confirmed card over a second incomplete reading
   // of that SAME weekday/time in the SAME observed calendar week.
   const coveredGhosts=parser.suppressCoveredCardGhosts(
     unresolved,draft.ocrRows,cardCaptures,sourceContexts);
   unresolved=coveredGhosts.rows;
   // Both screenshots can contain the same time-only fallback. Only collapse
   // these when they have an independently confirmed overlapping shift.
   const overlap=cardCaptures.some((a,i)=>cardCaptures.some((b,j)=>j>i&&
      a.some(x=>x.date&&b.some(y=>y.date===x.date&&y.startTime===x.startTime&&y.endTime===x.endTime))));
   if(overlap){
     const maxObserved=new Map();
     for(const counts of observedTimes)for(const [key,n] of counts)
       maxObserved.set(key,Math.max(maxObserved.get(key)||0,n));
     const knownByTime=new Map();
     for(const row of draft.ocrRows){
       const key=row.startTime+"|"+row.endTime;
       knownByTime.set(key,(knownByTime.get(key)||0)+1);
     }
     const remaining=new Map();
     unresolved=unresolved.filter(row=>{
       const key=row.startTime+"|"+row.endTime;
       if(!remaining.has(key))
         remaining.set(key,Math.max(0,(maxObserved.get(key)||0)-(knownByTime.get(key)||0)));
       if(remaining.get(key)<=0)return false;
       remaining.set(key,remaining.get(key)-1);
       return true;
     });
   }
   draft.rows=[...draft.ocrRows,...unresolved];
   const unreadableCards=diagnostics.filter(d=>d.method==="cards")
     .reduce((sum,d)=>sum+(d.unreadable||0),0);
   draft.openReviewId=undefined;
   const report=["Command schedule OCR diagnostics",
     "Month picker fallback: "+yr+"-"+String(mo).padStart(2,"0"),
     "Image calendar headers: "+sourceContexts.map((h,i)=>
       (i+1)+":"+(h.fromHeader?"visible ":"fallback ")+
       h.year+"-"+String(h.month).padStart(2,"0")+
       (h.weekStart?" week "+h.weekStart:"")).join("; "),
     "Weekday/date corrections: "+correctedWeekRows.length,
     "Weekday dates recovered from corroborated week: "+corroboratedWeekRows.length,
     "Duplicate incomplete card readings suppressed: "+coveredGhosts.suppressed,
     "Card-anchored OCR: full-page date/time guesses are never added as new shifts",
     "Images: "+files.length,
     ...diagnostics.map(x=>x.method==="cards"?
       "Image "+x.image+": "+x.cards+" cards, "+x.dated+
       " with date and time, "+(x.unreadable||0)+" unreadable times, "+
       (x.spatialRecovered||0)+" time"+(x.spatialRecovered===1?"":"s")+
       " recovered from card positions":
       x.method==="spatial"?
       "Image "+x.image+": card-specific fallback, enhanced "+(x.enhanced?"yes":"no")+
       ", top "+(x.top?"yes":"no"):
       "Image "+x.image+": first pass "+x.primaryTimes+" times / "+x.firstDated+
       " dated; enhanced "+(x.enhanced?"yes":"unavailable")+
       "; top crop "+(x.top?"yes":"not needed")+
       "; strongest read "+x.visibleTimes+" times, "+x.dated+" dated, "+x.dateNeeded+
       " need dates, "+x.reviewOnly+" need confirmation"),
     "Combined: "+draft.ocrRows.length+" dated, "+unresolved.length+" without dates or times."+
       (undated.length>unresolved.length?" Removed "+(undated.length-unresolved.length)+" overlapping OCR duplicates.":""),
     "No screenshot, raw OCR text or personal shift details included."].join("\n");
   draft.ocrDiagnostics=report;
   const details=document.querySelector("#schedule-diagnostics");
   if(details)details.hidden=false;
   const reportBox=document.querySelector("#schedule-diagnostics-text");
   if(reportBox)reportBox.textContent=report;
   sortedDraft(draft.rows);importPreview();
   status.textContent=draft.ocrRows.length+" dated shift"+(draft.ocrRows.length===1?"":"s")+" found"+
     (unresolved.length?"; "+unresolved.length+" shift"+(unresolved.length===1?"":"s")+" need review.":".")+
     (unreadableCards?" "+unreadableCards+" card"+(unreadableCards===1?"":"s")+" still could not be read and were not added as blank shifts.":"")+
     " Review against the screenshots before saving.";
  }catch(error){status.textContent=error.message||"Could not read the screenshot. Try Live Text from Photos.";}
  finally{
    if(worker)try{await worker.terminate();}catch(e){}
    if(button)button.disabled=false;
    ui.ocrBusy=false;
  }
 }
 function handleAction(b){
  const action=b.dataset.action;
  if(action==="schedule-jump"){ui.domain=b.dataset.domain||"work";if((ui.domain==="work"&&ui.mode==="day")||(ui.domain!=="work"&&ui.mode==="scheduled"))ui.mode="week";if(b.dataset.date){ui.selected=b.dataset.date;ui.mode="week";}openSchedule();return true;}
  if(!action.startsWith("schedule-"))return false;
  if(action==="schedule-domain"){ui.domain=b.dataset.domain;if((ui.domain==="work"&&ui.mode==="day")||(ui.domain!=="work"&&ui.mode==="scheduled"))ui.mode="week";rememberUi();openSchedule(false);}
  if(action==="schedule-mode"){ui.mode=b.dataset.mode;rememberUi();openSchedule(false);}
  if(action==="schedule-period"){ui.periodMode=b.dataset.period==="pay"?"pay":"work";rememberUi();openSchedule(false);}
  if(action==="schedule-select"){ui.selected=b.dataset.date;if(ui.mode==="scheduled"){ui.mode="week";rememberUi();}openSchedule(false);}
  if(action==="schedule-prev"||action==="schedule-next"){const sign=action==="schedule-prev"?-1:1,d=fromDate(ui.selected);ui.selected=localDate(ui.mode==="day"?shiftDate(d,sign):ui.mode==="week"?shiftDate(d,7*sign):new Date(d.getFullYear(),d.getMonth()+sign,Math.min(d.getDate(),new Date(d.getFullYear(),d.getMonth()+sign+1,0).getDate())));openSchedule(false);}
  if(action==="schedule-today"){ui.selected=localDate(new Date());openSchedule(false);}
  if(action==="schedule-add"){eventForm();}
  if(action==="schedule-edit"){const e=events().find(x=>x.id===b.dataset.id);if(e)eventForm(e);}
  if(action==="schedule-delete"){if(confirm("Delete this event"+(events().find(x=>x.id===b.dataset.id)?.repeat==="weekly"?" and all its repeats":"")+"?")){updateEvents(events().filter(e=>e.id!==b.dataset.id));closeSheet();toast("Event deleted");}}
  if(action==="schedule-import"){importForm();}
  if(action==="schedule-ocr"){readScreenshots();}
  if(action==="schedule-copy-diagnostics"){
    const report=ui.workingImport?.ocrDiagnostics||"No OCR diagnostics yet.";
    if(navigator.clipboard?.writeText){
      navigator.clipboard.writeText(report).then(()=>toast("OCR diagnostics copied"))
        .catch(()=>prompt("Copy diagnostics:",report));
    }else prompt("Copy diagnostics:",report);
    return true;
  }
  if(action==="schedule-workweek"){workweekForm();}
  if(action==="schedule-review-toggle"){toggleRow(+b.dataset.index);return true;}
   if(action==="schedule-review-done"){toggleRow(+b.dataset.index,true);return true;}
   if(action==="schedule-add-review"){
    const draft=ui.workingImport;
    if(draft){
     const month=document.querySelector("#schedule-month")?.value||ui.selected.slice(0,7);
     const date=ui.selected.startsWith(month)?ui.selected:month+"-01";
     preserveReviewEdits();
     draft.rows.push({id:uid(),domain:draft.domain,title:draft.domain==="work"?"Work shift":draft.domain==="school"?"Class":"Event",date,startTime:"",endTime:"",allDay:false,location:"",notes:"",breakMinutes:null,repeat:"none",weekdays:[],until:""});
     draft.openReviewId=draft.rows[draft.rows.length-1].id;
     importPreview();
      const newIndex=draft.rows.findIndex(e=>e.id===draft.openReviewId);
      const target=document.querySelector("#schedule-review-"+newIndex);
      if(target)target.scrollIntoView({block:"nearest",behavior:"smooth"});
    }
   }
   if(action==="schedule-parse"){
   const draft=ui.workingImport;if(!draft)return true;
   draft.domain=document.querySelector("#import-domain").value;
   draft.raw=document.querySelector("#schedule-raw-text").value;
   const [yr,mo]=(document.querySelector("#schedule-month")?.value||ui.selected.slice(0,7)).split("-").map(Number);
    draft.rows=window.CommandImportParser.reconcileRows(parseImportedText(draft.raw,draft.domain,yr,mo),draft.domain,usualWorkdays());
    draft.ocrRows=[];
    draft.openReviewId=undefined;
   importPreview();
  }
  return true;
 }
 function handleInput(target){
  if(target?.id==="schedule-image-input"){readScreenshots();return true;}
  if(target?.classList?.contains("work-park-select")){
     const label=target.closest(".work-fields")?.querySelector(".work-location-label");
     if(label)label.textContent=(target.value==="IOA"?"Island":"Area")+" (optional)";
     return true;
   }
   if(target?.classList?.contains("work-assignment-select")){
    const group=target.closest(".work-fields");
    const zone=group?.querySelector(".work-zone-field");
    if(zone)zone.hidden=target.value!=="zones";
    return true;
   }
   if(target?.id==="ev-domain"){
    const isWork=target.value==="work";
    const work=document.querySelector("#event-work-fields"),other=document.querySelector(".event-general-location"),breaks=document.querySelector("#event-break-fields");
    if(work)work.hidden=!isWork;
    if(other)other.hidden=isWork;
    if(breaks)breaks.hidden=!isWork;
    return true;
   }
   if(target?.classList?.contains("schedule-break-mode")){
    const manual=target.closest(".schedule-break-inputs")?.querySelector(".schedule-break-manual");
    if(manual)manual.hidden=target.value!=="manual";
    return true;
   }
   if(target?.name==="repeat"){const box=document.querySelector("#schedule-repeat-options");if(box)box.hidden=target.value!=="weekly";return true;}
  return false;
 }
 function handleSubmit(form){
  if(form.id==="schedule-workweek-form"){
    const days=new FormData(form).getAll("usualDay").map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=6);
    if(!days.length){alert("Choose at least one usual workday.");return true;}
    setSchedulePrefs({usualWorkdays:workWeekOrder.filter(d=>days.includes(d))});
    closeSheet();openSchedule(false);toast("Usual workdays saved");
    return true;
  }
  if(form.id==="schedule-event-form"){
   const values=new FormData(form);
   const id=form.dataset.id||uid();
   const date=parseIso(values.get("date"));
   const allDay=values.has("allDay");
   const startTime=String(values.get("startTime")||""),endTime=String(values.get("endTime")||"");
   const repeat=values.get("repeat")==="weekly"?"weekly":"none";
   const weekdays=repeat==="weekly"?values.getAll("weekday").map(Number):[];
   const until=parseIso(values.get("until"));
   if(!date){alert("Choose a valid date.");return true;}
   if(!allDay&&(!startTime||!endTime)){alert("Enter start and end times, or choose All day.");return true;}
   if(!allDay&&startTime===endTime){alert("Start and end times cannot be the same.");return true;}
   if(repeat==="weekly"&&!weekdays.length){alert("Select at least one repeat day.");return true;}
   if(until&&until<date){alert("Repeat-until date cannot be before the start date.");return true;}
   const domain=String(values.get("domain"));
   let manualBreak=null;
   if(domain==="work"&&!allDay){
     try{manualBreak=breakValue(values,"",{startTime,endTime,allDay});}
     catch(err){alert(err.message);return true;}
   }
   const item={id,domain,title:String(values.get("title")||"").trim().slice(0,140),date,startTime:allDay?"":startTime,endTime:allDay?"":endTime,allDay,breakMinutes:manualBreak,
    location:String(values.get(domain==="work"?"location":"generalLocation")||"").trim().slice(0,200),
    park:domain==="work"?String(values.get("park")||"IOA"):"",assignment:domain==="work"?String(values.get("assignment")||""):"",
    zoneColor:domain==="work"?String(values.get("zoneColor")||""):"",
    notes:String(values.get("notes")||"").trim().slice(0,2000),repeat,weekdays,until};
   if(!item.title){alert("Enter a title.");return true;}
   ui.selected=date;
   ui.domain=domain;
   if((domain==="work"&&ui.mode==="day")||(domain!=="work"&&ui.mode==="scheduled"))ui.mode="week";
   rememberUi();
   updateEvents(events().some(e=>e.id===id)?events().map(e=>e.id===id?item:e):[...events(),item]);
   closeSheet();toast(domain==="work"?"Shift saved":"Event saved");return true;
  }
  if(form.id==="schedule-import-form"){
   const draft=ui.workingImport;if(!draft)return true;
   const v=new FormData(form),incoming=[],existing=new Set(events().map(e=>[e.domain,e.date,e.startTime,e.endTime].join("|")));
   for(let i=0;i<draft.rows.length;i++){
    if(!v.has("include-"+i))continue;
    const date=parseIso(v.get("date-"+i)),startTime=String(v.get("start-"+i)||""),endTime=String(v.get("end-"+i)||"");
    if(!date||!startTime||!endTime||timekeeping.scheduledMinutes({startTime,endTime})==null){alert("Check the dates and times for selected events.");return true;}
    let manualBreak=null;
    if(draft.domain==="work"){
      try{manualBreak=breakValue(v,i,{startTime,endTime});}
      catch(err){alert("Shift "+(i+1)+": "+err.message);return true;}
    }
    const key=[draft.domain,date,startTime,endTime].join("|");
    if(existing.has(key))continue;existing.add(key);
    incoming.push({id:uid(),domain:draft.domain,title:String(v.get("title-"+i)||"").trim()||"Event",date,startTime,endTime,allDay:false,
      location:String(v.get("location-"+i)||"").trim(),park:draft.domain==="work"?String(v.get("park-"+i)||"IOA"):"",
      assignment:draft.domain==="work"?String(v.get("assignment-"+i)||""):"",
      zoneColor:draft.domain==="work"?String(v.get("zoneColor-"+i)||""):"",
      notes:String(v.get("notes-"+i)||"").trim(),breakMinutes:manualBreak,repeat:"none",weekdays:[],until:""});
   }
   if(!incoming.length){toast("No new events selected");return true;}
   ui.domain=draft.domain;
   ui.selected=incoming[0].date;
   if((ui.domain==="work"&&ui.mode==="day")||(ui.domain!=="work"&&ui.mode==="scheduled"))ui.mode="week";
   rememberUi();
   updateEvents([...events(),...incoming]);
   ui.workingImport=null;closeSheet();toast(incoming.length+" event"+(incoming.length===1?"":"s")+" added");return true;
  }
  return false;
 }
 function setDomain(domain){if(["work","school","personal","all"].includes(domain)){ui.domain=domain;if((domain==="work"&&ui.mode==="day")||(domain!=="work"&&ui.mode==="scheduled"))ui.mode="week";rememberUi();}}
 return{render,homeSummary,homeWorkShifts,handleAction,handleInput,handleSubmit,setDomain};
}
window.CommandSchedule={create,validate:(e)=>({
 id:String(e.id||uid()).slice(0,150),domain:Object.hasOwn(DOMAINS,e.domain)?e.domain:"personal",
 title:String(e.title||"Untitled event").slice(0,140),date:parseIso(e.date),startTime:/^\d\d:\d\d$/.test(e.startTime||"")?e.startTime:"",endTime:/^\d\d:\d\d$/.test(e.endTime||"")?e.endTime:"",
 allDay:!!e.allDay,location:String(e.location||"").slice(0,200),notes:String(e.notes||"").slice(0,2000),
 breakMinutes:timekeeping.validOverride(e.breakMinutes),
 park:["IOA","USF","CityWalk","Other"].includes(e.park)?e.park:(e.domain==="work"?"IOA":""),
 assignment:["lead","support","zones","rtc","detail","other"].includes(e.assignment)?e.assignment:"",
 zoneColor:["red","orange","yellow","green","blue","purple"].includes(e.zoneColor)?e.zoneColor:"",
 repeat:e.repeat==="weekly"?"weekly":"none",weekdays:Array.isArray(e.weekdays)?e.weekdays.map(Number).filter(n=>n>=0&&n<=6):[],until:parseIso(e.until)
}),parseImportedText};
})();