/* Schedule screenshot parser: works with OCR text and optional positioned TSV words.
   All extracted entries are tentative until reviewed and saved by the user. */
(function(){
"use strict";
const MONTHS=["january","february","march","april","may","june","july","august","september","october","november","december"];
const WEEKDAYS=["sun","mon","tue","wed","thu","fri","sat"];
const pad=n=>String(n).padStart(2,"0");
const uid=()=>typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():"shift-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const clean=s=>String(s||"").replace(/[\u2013\u2014\u2212\u2011\u2010]/g,"-").replace(/[\u00a0]/g," ").replace(/[ \t]+/g," ").trim();
const timeRegex=/\b(\d{1,2})[:.]([0-5]\d)\s*(AM|PM)\s*[-–—]\s*(\d{1,2})[:.]([0-5]\d)\s*(AM|PM)\b/i;
const dateIso=(year,month,day)=>{
 const d=new Date(year,month-1,day);
 return d.getFullYear()===year&&d.getMonth()===month-1&&d.getDate()===day?year+"-"+pad(month)+"-"+pad(day):"";
};
const monthIndex=name=>MONTHS.findIndex(s=>s.startsWith(String(name||"").toLowerCase().replace(".","")));
function context(text,year,month){
 const s=String(text||"");
 const m=s.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(20\d{2})\b/i);
 if(m){const ix=monthIndex(m[1]);if(ix!==-1)return {year:+m[2],month:ix+1,fromHeader:true};}
 return {year:Number.isInteger(year)?year:new Date().getFullYear(),month:Number.isInteger(month)&&month>=1&&month<=12?month:new Date().getMonth()+1,fromHeader:false};
}
function timeRange(text){
 const s=clean(text);
 const m=timeRegex.exec(s);
 if(!m)return null;
 const to24=(h,minutes,suffix)=>{
   const hour=+h,mm=+minutes;
   if(hour<1||hour>12||mm>59)return null;
   return pad(hour%12+(suffix.toUpperCase()==="PM"?12:0))+":"+pad(mm);
 };
 const startTime=to24(m[1],m[2],m[3]),endTime=to24(m[4],m[5],m[6]);
 if(!startTime||!endTime||startTime===endTime)return null;
 return{startTime,endTime,overnight:endTime<startTime,matched:m[0],index:m.index};
}
function explicitDate(s,ctx){
 const txt=clean(s);
 let m=txt.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
 if(m){const date=dateIso(+m[1],+m[2],+m[3]);if(date)return date;}
 m=txt.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
 if(m){let y=m[3]?+m[3]:ctx.year;if(y<100)y+=2000;const date=dateIso(y,+m[1],+m[2]);if(date)return date;}
 m=txt.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?!\s*[-–]\s*\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i);
 if(m){const ix=monthIndex(m[1]);if(ix!==-1){const date=dateIso(m[3]?+m[3]:ctx.year,ix+1,+m[2]);if(date)return date;}}
 return "";
}
function dayFromPrefix(raw){
 const str=clean(raw).replace(/[^A-Za-z0-9]+/g," ").trim();
 // Only accept a short weekday/day label, never an arbitrary number in a description.
 const m=str.match(/^(?:(Sun(?:day)?|Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:rs?(?:day)?)?|Fri(?:day)?|Sat(?:urday)?)\.?\s*)?([1-9]|[12]\d|3[01])(?:\s*[.:,])?$/i);
 if(!m)return null;
 return{day:+m[2],weekday:m[1]||""};
}
// Only a visible calendar date may anchor a shift. OCR times do not imply
// consecutive workdays, even when they match the user's usual work pattern.
function weekdayOnly(line){
 const m=clean(line).match(/^(Sun(?:day)?|Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:rs?(?:day)?)?|Fri(?:day)?|Sat(?:urday)?)\.?$/i);
 return m?m[1]:"";
}
function weekdayMatches(label,date){
 return !label||WEEKDAYS[new Date(date+"T12:00:00").getDay()]===label.toLowerCase().slice(0,3);
}
// A week in the selected month may contain dates in the previous/next one.
// Require a visible weekday and an unambiguous match when crossing months.
function observedWeekdayDate(ctx,day,label){
 if(!label)return "";
 const offsets=[0];
 if(day<=7)offsets.push(1);
 if(day>=24)offsets.push(-1);
 const matches=[];
 for(const offset of offsets){
  const anchor=new Date(ctx.year,ctx.month-1+offset,1);
  const date=dateIso(anchor.getFullYear(),anchor.getMonth()+1,day);
  if(date&&weekdayMatches(label,date))matches.push(date);
 }
 return matches.length===1?matches[0]:"";
}
function labeledDay(line,ctx,nearbyWeekday=""){
 const candidate=dayFromPrefix(line);
 if(!candidate)return "";
 const label=candidate.weekday||nearbyWeekday;
 return label?observedWeekdayDate(ctx,candidate.day,label):dateIso(ctx.year,ctx.month,candidate.day);
}
function rowEvidence(prefix,lines,index,ctx){
 const confidence=ctx.fromHeader?"high":"medium";
 const reason=ctx.fromHeader?"Date and time visible in screenshot":"Day visible; month from selected schedule";
 const explicit=explicitDate(prefix,ctx);
 if(explicit)return {date:explicit,confidence:"high",reason:"Explicit date and time visible"};
 const direct=labeledDay(prefix,ctx);
 if(direct)return {date:direct,confidence,reason};
 let laterWeekday="";
 for(let i=index-1;i>=Math.max(0,index-6);i--){
   const line=clean(lines[i]);
   if(timeRange(line)||/\b(?:Inbox|Home|Menu|Shortcuts|Request)\b/i.test(line))break;
   const weekday=weekdayOnly(line);
   if(weekday){
     if(laterWeekday)break;
     laterWeekday=weekday;
     continue;
   }
   const fullDate=explicitDate(line,ctx);
   const precedingWeekday=weekdayOnly(lines[i-1]||"");
   const date=fullDate&&line.length<42?fullDate:labeledDay(line,ctx,laterWeekday||precedingWeekday);
   if(date){
     if(!weekdayMatches(laterWeekday,date)||!weekdayMatches(precedingWeekday,date))break;
     return {date,confidence:fullDate?"high":confidence,reason:fullDate?"Explicit date beside shift":reason};
   }
 }
 return null;
}
function parkFrom(text){
 const s=clean(text);
 if(/\b(?:City\s*Walk|CityWalk|CW)\b/i.test(s))return "CityWalk";
 if(/\b(?:USF|Universal Studios Florida)\b/i.test(s)&&!/\bIOA\b/i.test(s))return "USF";
 if(/\b(?:IOA|Islands of Adventure)\b/i.test(s))return "IOA";
 return "IOA"; // Current work location default. Changeable during review.
}
function locationFrom(text,domain){
  if(domain!=="work")return "";
  const s=clean(text).replace(/\s*\/\s*/g,"/");
  if(/\b(?:WW\s*o\s*HP|Wizarding\s+World(?:\s+of\s+Harry\s+Potter)?|Hogsmeade(?:\s+Village)?)\b/i.test(s))return "Hogsmeade Village";
  if(/\bIOA\s*\/\s*Lost\b|\bLost\s+Continent\b/i.test(s))return "Lost Continent";
  if(/\bIOA\s*\/\s*Rescue\b|\bRescue\b/i.test(s))return "Rescue";
  if(/\bMarvel\b/i.test(s))return "Marvel";
  if(/\bPort of Entry\b/i.test(s))return "Port of Entry";
  if(/\bUSF\s*\/\s*London\b/i.test(s))return "London";
  if(/\bUSF\s*\/\s*San Francisco\b/i.test(s))return "San Francisco";
  return "";
 }
 function activityFrom(text){
 const s=clean(text),match=s.match(/\b(Red|Orange|Yellow|Green|Blue|Purple)\s*Zone\b/i);
 if(match)return {assignment:"zones",zoneColor:match[1].toLowerCase(),assignmentEstimated:false};
 // Cropped shift-card OCR sometimes drops the final 'a' in Area.
 if(/\b(?:Area|Are)[\s/-]*Support\b/i.test(s))return {assignment:"support",zoneColor:"",assignmentEstimated:false};
  if(/\bRTC\b/i.test(s))return {assignment:"rtc",zoneColor:"",assignmentEstimated:false};
 if(/\bDetail\b/i.test(s))return {assignment:"detail",zoneColor:"",assignmentEstimated:false};
 if(/\bZones?\b/i.test(s))return {assignment:"zones",zoneColor:"",assignmentEstimated:false};
 if(/\bLead(?:\s+Attn?d)?\b/i.test(s))return {assignment:"lead",zoneColor:"",assignmentEstimated:false};
 return {assignment:"",zoneColor:"",assignmentEstimated:false};
}
function makeEvent(date,time,domain,description,confidence="high",reason="Date and times found"){
 const assignment=domain==="work"?activityFrom(description):{assignment:"",zoneColor:"",assignmentEstimated:false};
 return {id:uid(),domain,title:domain==="work"?"Work shift":domain==="school"?"Class":"Event",
  date,startTime:time.startTime,endTime:time.endTime,allDay:false,
  park:domain==="work"?parkFrom(description):"",location:locationFrom(description,domain),notes:"",
  assignment:assignment.assignment,zoneColor:assignment.zoneColor,assignmentEstimated:assignment.assignmentEstimated,
  dateConfidence:confidence,confidenceReason:reason,estimatedDate:confidence==="low",
  repeat:"none",weekdays:[],until:""};
}
function unique(rows){const seen=new Set();return rows.filter(e=>{
 const key=[e.domain,e.date,e.startTime,e.endTime].join("|");
 if(seen.has(key))return false;seen.add(key);return true;
}).sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime));}
function fillSharedWorkLocation(rows,domain){
  // Never copy a neighboring shift's location: unknown is safer than incorrect.
  return rows;
 }
 function countRanges(text){return String(text||"").split(/\r?\n/).reduce((n,line)=>n+(timeRange(line)?1:0),0);}
function parseText(raw,domain,year,month){
 const lines=String(raw||"").split(/\r?\n/).map(clean).filter(Boolean).slice(0,500);
 const ctx=context(raw,year,month),results=[];
 for(let i=0;i<lines.length;i++){
  const time=timeRange(lines[i]);if(!time)continue;
  const prefix=lines[i].slice(0,time.index).trim();
  const evidence=rowEvidence(prefix,lines,i,ctx);
  if(!evidence)continue; // Unanchored OCR time is not a shift.
  let description=lines[i];
  for(let k=i+1;k<Math.min(lines.length,i+6);k++){
   if(timeRange(lines[k])||dayFromPrefix(lines[k])||weekdayOnly(lines[k]))break;
   description+=" "+lines[k];
  }
  results.push(makeEvent(evidence.date,time,domain,description,evidence.confidence,evidence.reason));
 }
 return unique(fillSharedWorkLocation(results,domain)).slice(0,100);
}
function wordsFromTsv(tsv){
 const lines=String(tsv||"").split(/\r?\n/);
 const header=lines[0]?.split("\t");
 if(!header||!header.includes("left")||!header.includes("text"))return[];
 const idx=Object.fromEntries(header.map((n,i)=>[n,i]));
 const out=[];
 for(let i=1;i<lines.length;i++){
  const cells=lines[i].split("\t");
  if(+cells[idx.level]!==5)continue;
  const text=clean(cells.slice(idx.text).join("\t"));
  const left=+cells[idx.left],top=+cells[idx.top],width=+cells[idx.width],height=+cells[idx.height];
  if(!text||!Number.isFinite(left)||!Number.isFinite(top)||!Number.isFinite(width)||!Number.isFinite(height))continue;
  out.push({text,left,right:left+width,top,center:top+height/2,height});
 }
 return out;
}
function parseTsv(tsv,raw,domain,year,month){
 const words=wordsFromTsv(tsv);
 if(words.length<5)return[];
 const ctx=context(raw,year,month);
 const maxX=Math.max(...words.map(w=>w.right)),maxY=Math.max(...words.map(w=>w.top+w.height));
 const heights=words.map(w=>w.height).filter(Boolean).sort((a,b)=>a-b);
 const median=heights[Math.floor(heights.length/2)]||16;
 const tolerance=Math.max(10,Math.min(24,median*.65));
 const lines=[];
 for(const word of [...words].sort((a,b)=>a.center-b.center||a.left-b.left)){
  let line=lines.find(l=>Math.abs(l.center-word.center)<=tolerance);
  if(!line){line={center:word.center,words:[]};lines.push(line);}
  line.words.push(word);
  line.center=(line.center*(line.words.length-1)+word.center)/line.words.length;
 }
 const timeLines=lines.map(l=>({...l,text:[...l.words].sort((a,b)=>a.left-b.left).map(w=>w.text).join(" ")}))
   .map(l=>({...l,time:timeRange(l.text)})).filter(l=>l.time);
 // A number in the left column is not sufficient evidence: week headings
 // also contain numbers. Require its own observed weekday label nearby.
 const candidates=words.filter(w=>w.left<maxX*.24)
   .map(w=>({word:w,match:w.text.match(/^\d{1,2}$/)}))
   .filter(v=>{
     if(!v.match||+v.match[0]<1||+v.match[0]>31)return false;
     const date=dateIso(ctx.year,ctx.month,+v.match[0]);
     if(!date)return false;
     return words.some(label=>label.left<maxX*.24&&weekdayOnly(label.text)&&
       weekdayMatches(weekdayOnly(label.text),date)&&
       Math.abs(label.center-v.word.center)<Math.max(52,median*4.5));
   });
 const out=[];
 for(const line of timeLines){
  const t=line.time;
  const maxDistance=Math.max(34,Math.min(90,maxX*.125));
  const target=[...candidates].filter(c=>Math.abs(c.word.center-line.center)<=maxDistance)
   .sort((a,b)=>Math.abs(a.word.center-line.center)-Math.abs(b.word.center-line.center))[0];
  if(!target)continue;
  const date=dateIso(ctx.year,ctx.month,+target.match[0]);
  if(!date||target.word.center>line.center+20)continue;
  // Capture text beneath this shift card, stopping before another shift row.
  const nextTimeY=Math.min(maxY+1,...timeLines.filter(l=>l.center>line.center+18).map(l=>l.center));
  const desc=words.filter(w=>w.left>maxX*.2&&w.center>=line.center-15&&w.center<Math.min(nextTimeY-20,line.center+165)).sort((a,b)=>a.center-b.center||a.left-b.left).map(w=>w.text).join(" ");
  out.push(makeEvent(date,t,domain,desc,ctx.fromHeader?"high":"medium",
    ctx.fromHeader?"Visible weekday and day beside shift":"Visible weekday and day; month from selected schedule"));
 }
 return unique(fillSharedWorkLocation(out,domain)).slice(0,100);
}
// A clipped or empty calendar day is not an observed shift.
function proposeClippedPrevious(raw,rows,domain){return rows;}

/**
 * Merge independent OCR passes into a single proposed schedule. A date inferred
 * from neighboring rows is not proof of a shift on a non-usual workday.
 * Explicitly observed dates still display even when they're outside the usual pattern.
 */
function reconcileRows(rows,domain,usualWorkdays=[5,6,0,1,2]){
 // Usual workdays are preferences, not evidence of a scheduled shift.
 const confidenceScore={high:300,medium:200,low:100};
 const validDate=value=>/^\d{4}-\d\d-\d\d$/.test(value||"")&&
    dateIso(+value.slice(0,4),+value.slice(5,7),+value.slice(8,10))===value;
 const strength=e=>(confidenceScore[e.dateConfidence]||100)+(e.startTime&&e.endTime?15:0)+(e.location?4:0)+(e.assignment?2:0)+(e.estimatedDate?-3:0);
 const map=new Map();
 for(const e of rows||[]){
  if(!e||!validDate(e.date))continue;
  // Reject any incomplete or estimated shift from all OCR passes.
  if(!e.startTime||!e.endTime||e.dateConfidence==="low"||e.estimatedDate)continue;
  const key=[e.domain,e.date,e.startTime,e.endTime].join("|");
  const old=map.get(key);
  if(!old||strength(e)>strength(old)){
   map.set(key,old?{
     ...e,
     location:e.location||old.location||"",
     assignment:e.assignment||old.assignment||"",
     zoneColor:e.zoneColor||old.zoneColor||"",
     park:e.park||old.park||"IOA"
    }:{...e});
  }
 }
 const merged=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date)||String(a.startTime||"").localeCompare(String(b.startTime||"")));
 // Multiple time ranges for one date can be real split shifts or conflicting
 // OCR. Keep both visible but require explicit selection.
 const byDate=new Map();
 for(const row of merged)if(row.domain==="work")byDate.set(row.date,(byDate.get(row.date)||0)+1);
 for(const row of merged)if(row.domain==="work"&&(byDate.get(row.date)||0)>1){
   row._include=false;row.dateConfidence="medium";
   row.confidenceReason="Multiple shift times on this date — review against screenshot";
 }
 return fillSharedWorkLocation(merged,domain);
}


// v38: Source-app calendar sections, not sequential dates.
const isCalendarHeading=line=>/^(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d$/i.test(clean(line))||
  /\b(?:[1-9]|[12]\d|3[01])\s*-\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+)?(?:[1-9]|[12]\d|3[01])\b/i.test(clean(line));
function parseTextV38(raw,domain,year,month){
 const lines=String(raw||"").split(/\r?\n/).map(clean).filter(Boolean).slice(0,600);
 const ctx=context(raw,year,month),results=[];
 let current="",confidence="medium",weekdayLabel="";
 for(let i=0;i<lines.length;i++){
  const line=lines[i],time=timeRange(line);
  if(!time&&isCalendarHeading(line)){current="";weekdayLabel="";continue;}
  if(!time){
   const weekday=weekdayOnly(line);
   if(weekday){weekdayLabel=weekday;current="";continue;}
   const direct=dayFromPrefix(line);
   const explicit=explicitDate(line,ctx);
   let date=direct?labeledDay(line,ctx,weekdayLabel):(!isCalendarHeading(line)&&line.length<43?explicit:"");
   if(date&&weekdayMatches(weekdayLabel,date)){
    const observedWeekday=!!weekdayLabel||!!direct?.weekday;
    current=date;confidence=!!explicit||(observedWeekday&&ctx.fromHeader)?"high":"medium";weekdayLabel="";
   }else if(date){current="";weekdayLabel="";}
   continue;
  }
  const prefix=line.slice(0,time.index).trim();
  const direct=rowEvidence(prefix,lines,i,ctx);
  const date=direct?.date||current;
  if(!date)continue;
  let description=line;
  for(let j=i+1;j<Math.min(i+12,lines.length);j++){
   if(timeRange(lines[j])||dayFromPrefix(lines[j])||weekdayOnly(lines[j])||isCalendarHeading(lines[j]))break;
   description+=" "+lines[j];
  }
  let level=direct?.confidence||confidence;
  const observedWeekday=lines.slice(Math.max(0,i-8),i).some(x=>weekdayOnly(x));
  const prefixLabel=dayFromPrefix(prefix);
  if(level==="high"&&!explicitDate(prefix,ctx)&&!observedWeekday&&!prefixLabel?.weekday&&!(date===current&&confidence==="high"))level="medium";
  const event=makeEvent(date,time,domain,description,level,
    level==="high"?"Observed weekday, day and shift times":"Date needs confirmation");
  if(level!=="high")event._include=false;
  results.push(event);
  current="";weekdayLabel="";
 }
 return unique(fillSharedWorkLocation(results,domain)).slice(0,100);
}
function parseTsvV38(tsv,raw,domain,year,month){
 const words=wordsFromTsv(tsv);if(words.length<5)return[];
 const ctx=context(raw,year,month);
 const maxX=Math.max(...words.map(w=>w.right)),maxY=Math.max(...words.map(w=>w.top+w.height));
 const heights=words.map(w=>w.height).filter(Boolean).sort((a,b)=>a-b),median=heights[Math.floor(heights.length/2)]||16;
 const tolerance=Math.max(10,Math.min(27,median*.8)),lines=[];
 for(const word of [...words].sort((a,b)=>a.center-b.center||a.left-b.left)){
  let line=lines.find(l=>Math.abs(l.center-word.center)<=tolerance);
  if(!line){line={center:word.center,words:[]};lines.push(line);}
  line.words.push(word);line.center=(line.center*(line.words.length-1)+word.center)/line.words.length;
 }
 const timed=lines.map(l=>({...l,text:[...l.words].sort((a,b)=>a.left-b.left).map(w=>w.text).join(" ")}))
  .map(l=>({...l,time:timeRange(l.text)})).filter(l=>l.time);
 const numerals=words.filter(w=>w.left<maxX*.27&&/^([1-9]|[12]\d|3[01])[,.]?$/.test(w.text))
  .map(word=>{
   const day=parseInt(word.text,10);
   const nearby=words.filter(w=>w!==word&&w.left<maxX*.27&&weekdayOnly(w.text)&&
     w.center<=word.center+30&&word.center-w.center<Math.max(120,median*8));
   const observed=nearby.map(w=>observedWeekdayDate(ctx,day,weekdayOnly(w.text))).filter(Boolean);
   const date=observed.length===1?observed[0]:nearby.length?"":dateIso(ctx.year,ctx.month,day);
   return {word,date};
  }).filter(v=>v.date);
 const result=[],used=new Set(),maxRange=Math.max(60,Math.min(115,median*5.5));
 for(const line of timed){
  const cardTokens=line.words.filter(w=>w.left>maxX*.17&&/\d|(?:AM|PM)/i.test(w.text));
  const timeLeft=cardTokens.length?Math.min(...cardTokens.map(w=>w.left)):maxX;
  const candidates=numerals.map(entry=>{
   const offset=line.center-entry.word.center;
   if(offset< -Math.max(25,median*1.5)||offset>maxRange||entry.word.left>=timeLeft-10)return null;
   const nearby=words.filter(w=>w.left<maxX*.27&&weekdayOnly(w.text)&&
     w.center<=entry.word.center+30&&entry.word.center-w.center<Math.max(120,median*8));
   const matching=nearby.find(w=>weekdayMatches(weekdayOnly(w.text),entry.date));
   if(nearby.length&&!matching)return null;
   if(words.some(w=>w!==entry.word&&Math.abs(w.center-entry.word.center)<median*1.5&&
      w.left>entry.word.left&&w.left<entry.word.right+135&&/^[-–—]$/.test(w.text)))return null;
   return {entry,high:!!matching,score:Math.abs(offset)+(matching?-20:12)};
  }).filter(Boolean).sort((a,b)=>a.score-b.score);
  if(!candidates.length)continue;
  const chosen=candidates[0],date=chosen.entry.date,key=date+"|"+line.time.startTime+"|"+line.time.endTime;
  if(used.has(key))continue;used.add(key);
  const nextY=Math.min(maxY+1,...timed.filter(x=>x.center>line.center+18).map(x=>x.center));
  const description=words.filter(w=>w.left>maxX*.20&&w.center>=line.center-20&&
    w.center<Math.min(nextY-12,line.center+Math.max(175,median*10)))
    .sort((a,b)=>a.center-b.center||a.left-b.left).map(w=>w.text).join(" ");
  const row=makeEvent(date,line.time,domain,description,chosen.high?"high":"medium",
    chosen.high?"Date and time visible in screenshot":"Date number aligned with shift; review date");
  if(!chosen.high)row._include=false;
  result.push(row);
 }
 return unique(fillSharedWorkLocation(result,domain)).slice(0,100);
}
function timeOnlyRows(raw,domain){
 const lines=String(raw||"").split(/\r?\n/).map(clean).filter(Boolean),out=[];
 for(let i=0;i<lines.length;i++){
  const time=timeRange(lines[i]);if(!time)continue;
  let description=lines[i];
  for(let j=i+1;j<Math.min(i+9,lines.length);j++){
   if(timeRange(lines[j])||dayFromPrefix(lines[j])||weekdayOnly(lines[j]))break;
   description+=" "+lines[j];
  }
  const row=makeEvent("",time,domain,description,"low","Date not read — enter it before saving");
  row.date="";row.estimatedDate=true;row._include=false;
  out.push(row);
 }
 return out;
}

// A user may import two overlapping scrolled views of the same week.
// Only coalesce undated card attempts when screenshots share a confirmed
// dated shift AND all confirmed dates fit within one seven-day period.
// Retain the maximum count of distinct same-time cards visible in any
// single image, so genuine Fri/Sat shifts with matching hours survive.
function reduceOverlappingCardUnknowns(captures){
 const kept=new Set();
 const known=row=>!!(row?.date&&row.startTime&&row.endTime&&
   row.dateConfidence==="high"&&!row.estimatedDate);
 const dateKey=r=>[r.domain,r.date,r.startTime,r.endTime].join("|");
 const timeKey=r=>r?.startTime&&r?.endTime?[r.domain,r.startTime,r.endTime].join("|"):"";
 const lists=(captures||[]).filter(x=>Array.isArray(x)&&x.length);
 for(const list of lists)for(const row of list)if(!known(row))kept.add(row);
 if(lists.length<2)return kept;
 const keys=lists.map(list=>new Set(list.filter(known).map(dateKey)));
 const visited=new Set();
 for(let i=0;i<lists.length;i++){
  if(visited.has(i))continue;
  const group=[i];visited.add(i);
  for(let k=0;k<group.length;k++){
   const a=group[k];
   for(let j=0;j<lists.length;j++){
    if(visited.has(j)||![...keys[a]].some(key=>keys[j].has(key)))continue;
    visited.add(j);group.push(j);
   }
  }
  if(group.length<2)continue;
  const dated=group.flatMap(ix=>lists[ix].filter(known));
  const dates=[...new Set(dated.map(r=>r.date))].sort();
  if(!dates.length)continue;
  const span=(new Date(dates[dates.length-1]+"T12:00:00")-
    new Date(dates[0]+"T12:00:00"))/86400000;
  if(span>6)continue; // Not provably a single overlapping week.
  const signatures=new Set(group.flatMap(ix=>lists[ix].map(timeKey)).filter(Boolean));
  for(const signature of signatures){
   const confirmed=new Set(dated.filter(r=>timeKey(r)===signature).map(dateKey));
   const observedMax=Math.max(...group.map(ix=>lists[ix].filter(r=>timeKey(r)===signature).length));
   const required=Math.max(0,observedMax-confirmed.size);
   const pending=group.flatMap(ix=>lists[ix].filter(r=>!known(r)&&timeKey(r)===signature));
   // Prefer richer OCR records if one undated row must be retained.
   pending.sort((a,b)=>Number(!!b.location)+Number(!!b.assignment)-Number(!!a.location)-Number(!!a.assignment));
   for(const row of pending.slice(required))kept.delete(row);
  }
 }
 return kept;
}

// Check neighboring-month OCR dates against complete, confirmed shifts.
// A truncated "Fri 11" can be read as "Fri 1" and otherwise become a
// plausible January 1. A valid weekday alone does not establish the week.
function verifyNeighboringMonth(rows,year,month){
 const prefix=year+"-"+pad(month)+"-";
 const sunday=date=>{
  const d=new Date(date+"T12:00:00");
  d.setDate(d.getDate()-d.getDay());
  return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
 };
 const confirmed=(rows||[]).filter(r=>r.date?.startsWith(prefix)&&
   r.dateConfidence==="high"&&r.startTime&&r.endTime);
 const weeks=new Set(confirmed.map(r=>sunday(r.date)));
 // If a complete week is independently corroborated by two distinct
 // adjacent-month dates, preserve it even if the selected month has no
 // matching shift.
 const external=new Map();
 for(const row of rows||[]){
  if(!row.date||row.date.startsWith(prefix)||!row.startTime||!row.endTime)continue;
  const week=sunday(row.date);
  if(!external.has(week))external.set(week,new Set());
  external.get(week).add(row.date);
 }
 const rejected=[];
 const accepted=(rows||[]).map(row=>{
  if(!row.date||row.date.startsWith(prefix))return row;
  const week=sunday(row.date);
  if(weeks.has(week)||(external.get(week)?.size||0)>=2){
   // The printed neighboring-month day now belongs to a confirmed week.
   if(row.dateConfidence==="medium"&&/neighboring month/i.test(row.confidenceReason||""))
    return {...row,dateConfidence:"high",confidenceReason:"Date corroborated by this schedule week",
      estimatedDate:false,_include:!!row.startTime&&!!row.endTime};
   return row;
  }
  // A single adjacent-month guess must never be silently saved.
  // Keep any recognized times available for explicit review.
  const review={...row,date:"",dateConfidence:"low",estimatedDate:true,_include:false,
    confidenceReason:"Date outside confirmed schedule week; check screenshot"};
  rejected.push(review);
  return null;
 }).filter(Boolean);
 return {accepted,rejected};
}
// Work-schedule screenshots may omit the week heading in a scrolled view.
// Reconcile its card weekdays only when two distinct dated cards in that
// SAME screenshot corroborate the same Sunday-to-Saturday week. A visible
// heading (attached to the card read) is even stronger evidence.
function stabilizeCardWeeks(captures){
 const weekdayIndex={sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6};
 const weekOf=value=>{
  if(!/^\d{4}-\d\d-\d\d$/.test(value||""))return "";
  const d=new Date(value+"T12:00:00");
  if(Number.isNaN(d.getTime()))return "";
  d.setDate(d.getDate()-d.getDay());
  return dateIso(d.getFullYear(),d.getMonth()+1,d.getDate());
 };
 const corrected=[];
 for(const capture of captures||[]){
  const rows=Array.isArray(capture)?capture:capture.rows||[];
  const declared=(Array.isArray(capture)?rows[0]?._ocrWeekStart:capture.weekStart)||"";
  const byWeek=new Map();
  for(const row of rows){
   if(!row?.date||row.dateConfidence!=="high"||!row.startTime||!row.endTime)continue;
   const week=weekOf(row.date);
   if(!week)continue;
   if(!byWeek.has(week))byWeek.set(week,new Set());
   byWeek.get(week).add(row.date);
  }
  const ordered=[...byWeek].sort((a,b)=>b[1].size-a[1].size);
  const inferred=!declared&&ordered[0]?.[1].size>=2&&
    (!ordered[1]||ordered[0][1].size>ordered[1][1].size)?ordered[0][0]:"";
  const anchor=declared||inferred;
  if(!anchor)continue;
  // When the week heading is cropped away, only repair a card bracketed
  // by dated cards from that same week. A later-week card below a new
  // heading must not inherit an earlier week's date.
  const positions=rows.filter(r=>inferred&&weekOf(r.date)===inferred&&
    r.dateConfidence==="high"&&Number.isInteger(r._ocrCardIndex))
    .map(r=>r._ocrCardIndex);
  const earliest=positions.length?Math.min(...positions):null;
  const latest=positions.length?Math.max(...positions):null;
  for(const row of rows){
   if(!declared&&earliest!=null&&Number.isInteger(row._ocrCardIndex)&&
       (row._ocrCardIndex<earliest||row._ocrCardIndex>latest))continue;
   const ordinal=weekdayIndex[String(row?._ocrWeekday||"").toLowerCase().slice(0,3)];
   if(ordinal==null||!row.startTime||!row.endTime)continue;
   const d=new Date(anchor+"T12:00:00");
   if(d.getDay()!==0)continue;
   d.setDate(d.getDate()+ordinal);
   const expected=dateIso(d.getFullYear(),d.getMonth()+1,d.getDate());
   if(!expected||row.date===expected)continue;
   // The weekday is taken from this card's own gutter, not from a
   // recurring-workday assumption or the previous calendar entry.
   row.date=expected;row.dateConfidence="high";row.estimatedDate=false;
   row._include=true;row._ocrWeekStart=anchor;
   row.confidenceReason=declared?"Week heading and printed weekday resolve OCR date":
     "Weekday corroborated by two dated shifts in this screenshot";
   corrected.push(row);
  }
 }
 return corrected;
}
// An OCR crop can correctly read the time and weekday of a shift but fail
// to read its date. Once another overlapping screenshot confirms that same
// weekday + time in the same actual week, the undated copy is not a new
// shift. This is deliberately stricter than matching time alone: two
// different dates can have the same work hours.
// A scrolled, cropped UKG schedule may lose a date digit while still
// preserving the printed weekday and card time. Recover that card only if
// other *observed* cards strongly establish one calendar week. No usual
// workdays, missing weekdays, or payroll assumptions are used.
function resolveMissingCardDatesFromWeek(captures,sourceContexts){
 const weekdayIndex={sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6};
 const weekOf=date=>{
  if(!/^\d{4}-\d\d-\d\d$/.test(date||""))return "";
  const d=new Date(date+"T12:00:00");
  if(Number.isNaN(d.getTime()))return "";
  d.setDate(d.getDate()-d.getDay());
  return dateIso(d.getFullYear(),d.getMonth()+1,d.getDate());
 };
 const rows=(captures||[]).flatMap((capture,imageIndex)=>
  (Array.isArray(capture)?capture:capture?.rows||[]).map(row=>({row,imageIndex})));
 const known=rows.filter(({row})=>row.date&&row.dateConfidence==="high"&&
  row.startTime&&row.endTime&&weekOf(row.date));
 const dates=new Set(known.map(({row})=>row.date));
 const weeks=new Set(known.map(({row})=>weekOf(row.date)));
 // Require at least three independent dated shifts, all in one week.
 if(dates.size<3||weeks.size!==1)return [];
 const week=[...weeks][0],recovered=[];
 const start=new Date(week+"T12:00:00");
 for(const {row,imageIndex} of rows){
  if(row.date||!row.startTime||!row.endTime||row._omitFromReview)continue;
  const weekday=String(row._ocrWeekday||"").toLowerCase().slice(0,3);
  const ordinal=weekdayIndex[weekday];
  if(ordinal==null||!Number.isInteger(row._ocrCardIndex))continue;
  const otherWeek=sourceContexts?.[imageIndex]?.weekStart||row._ocrWeekStart||"";
  if(otherWeek&&otherWeek!==week)continue;
  const sameImage=known.filter(k=>k.imageIndex===imageIndex&&
   weekOf(k.row.date)===week&&Number.isInteger(k.row._ocrCardIndex));
  if(!sameImage.length)continue;
  // A later-week card below Saturday (or an earlier week card above Sunday)
  // cannot inherit this week's date. Order must agree with printed weekdays.
  if(sameImage.some(({row:knownRow})=>{
   const knownOrdinal=new Date(knownRow.date+"T12:00:00").getDay();
   return row._ocrCardIndex<knownRow._ocrCardIndex?ordinal>=knownOrdinal:
    row._ocrCardIndex>knownRow._ocrCardIndex?ordinal<=knownOrdinal:
    true;
  }))continue;
  const target=new Date(start);
  target.setDate(target.getDate()+ordinal);
  const expected=dateIso(target.getFullYear(),target.getMonth()+1,target.getDate());
  if(!expected||dates.has(expected))continue;
  const printed=Number(row._ocrDayRead||0);
  const expectedDay=String(target.getDate());
  const digitAgrees=!printed||expectedDay===String(printed)||
    expectedDay.includes(String(printed));
  // OCR sometimes turns a clearly printed "Fri 25" into "Fri 29".
  // If digit recognition conflicts, override it ONLY when the printed
  // weekday is directly adjacent in both card order and calendar date
  // to a *confirmed* shift in the SAME screenshot, and the whole week
  // is already corroborated by at least three other dated shifts.
  // Limit conflicting two-digit OCR corrections to the same tens digit.
  // Thus "29" can be a misread of "25", but "17" cannot be silently
  // transformed into "25" even if the card ordering fits.
  const slipPlausible=String(printed).length===2&&expectedDay.length===2&&
    String(printed)[0]===expectedDay[0];
  const consecutiveEvidence=sameImage.some(({row:knownRow})=>{
   const otherDay=new Date(knownRow.date+"T12:00:00").getDay();
   const cardDistance=row._ocrCardIndex-knownRow._ocrCardIndex;
   return Math.abs(cardDistance)===1&&
     Math.abs(ordinal-otherDay)===1&&
     Math.sign(cardDistance)===Math.sign(ordinal-otherDay);
  });
  if(!digitAgrees&&!(slipPlausible&&consecutiveEvidence))continue;
  row.date=expected;row.dateConfidence="high";row.estimatedDate=false;
  row._include=true;row._ocrWeekStart=week;
  row.confidenceReason=digitAgrees?
    "Date corroborated by printed weekday and "+dates.size+" other shifts in the same week":
    "Date recovered from printed weekday, adjacent confirmed shift and "+
      dates.size+" other dates; OCR day digit disagreed";
  recovered.push(row);
  dates.add(expected);
 }
 return recovered;
}
function suppressCoveredCardGhosts(unresolved,confirmed,cardCaptures,sourceContexts){
 const weekdayNames=["sun","mon","tue","wed","thu","fri","sat"];
 const weekOf=date=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||""))return "";
  const d=new Date(date+"T12:00:00");
  if(Number.isNaN(d.getTime()))return "";
  d.setDate(d.getDate()-d.getDay());
  return dateIso(d.getFullYear(),d.getMonth()+1,d.getDate());
 };
 const sourceRows=(cardCaptures||[]).flat();
 const sourceWeeks=new Map();
 const weeksFor=index=>{
  if(!Number.isInteger(index)||index<0)return new Set();
  if(sourceWeeks.has(index))return sourceWeeks.get(index);
  const weeks=new Set();
  const declared=sourceContexts?.[index]?.weekStart;
  if(declared&&weekOf(declared)===declared)weeks.add(declared);
  for(const row of sourceRows){
   if(row?._ocrImageIndex!==index||!row.date||!row.startTime||
      !row.endTime||row.dateConfidence!=="high")continue;
   const week=weekOf(row.date);
   if(week)weeks.add(week);
  }
  sourceWeeks.set(index,weeks);
  return weeks;
 };
 let suppressed=0;
 const rows=(unresolved||[]).filter(ghost=>{
  const weekday=String(ghost?._ocrWeekday||"").toLowerCase().slice(0,3);
  const image=ghost?._ocrImageIndex;
  if(!weekdayNames.includes(weekday)||!ghost.startTime||!ghost.endTime)return true;
  const weeks=weeksFor(image);
  // A scrolled screenshot can contain portions of two weeks. Never
  // suppress on the basis of ambiguous source-week context.
  if(weeks.size!==1)return true;
  const sourceWeek=[...weeks][0];
  const covered=(confirmed||[]).some(known=>{
   if(!known.date||known.domain!==ghost.domain||
      known.startTime!==ghost.startTime||known.endTime!==ghost.endTime)return false;
   const dated=new Date(known.date+"T12:00:00");
   if(weekOf(known.date)!==sourceWeek||weekdayNames[dated.getDay()]!==weekday)return false;
   if(ghost.assignment&&known.assignment&&ghost.assignment!==known.assignment)return false;
   if(ghost.location&&known.location&&ghost.location!==known.location)return false;
   return true;
  });
  if(covered)suppressed++;
  return !covered;
 });
 return {rows,suppressed};
}

window.CommandImportParser={parseText:parseTextV38,parseTsv:parseTsvV38,timeOnlyRows,countRanges,context,timeRange,proposeClippedPrevious,reconcileRows,verifyNeighboringMonth,stabilizeCardWeeks,resolveMissingCardDatesFromWeek,reduceOverlappingCardUnknowns,suppressCoveredCardGhosts};
})();