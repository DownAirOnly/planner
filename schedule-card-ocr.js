/* Shift-card OCR for the light-blue UKG/My Schedule calendar format.
   Uses the colored card boundaries to keep each date/time/position together.
   Other screenshot formats continue through the generic parser. */
(function(){
"use strict";
const dayNames=["sun","mon","tue","wed","thu","fri","sat"];
const monthNames=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
const clean=t=>String(t||"").replace(/\u00a0/g," ").replace(/[–—−]/g,"-").replace(/\s+/g," ").trim();
function isoDate(year,month,day){
 const d=new Date(year,month-1,day);
 if(d.getFullYear()!==year||d.getMonth()!==month-1||d.getDate()!==day)return "";
 return year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
}
// Visible weeks can cross month boundaries (Mar 30–Apr 5).
// Use only uniquely matching weekday/day labels near a boundary.
function dateFromObservedWeekday(year,month,day,weekday){
 const offsets=[0];
 if(day<=7)offsets.push(1);
 if(day>=24)offsets.push(-1);
 const matches=[];
 for(const offset of offsets){
  const start=new Date(year,month-1+offset,1);
  const date=isoDate(start.getFullYear(),start.getMonth()+1,day);
  if(date&&dayNames[new Date(date+"T12:00:00").getDay()]===weekday)
   matches.push({date,adjacentMonth:offset!==0});
 }
 return matches.length===1?matches[0]:null;
}
function observedDay(text,year,month,weekStart=""){
 const lines=String(text||"").split(/\r?\n/).map(clean).filter(Boolean);
 const found=[];
 for(let i=0;i<lines.length;i++){
  const match=/^(Sun(?:day)?|Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?)\.?(?:\s*([1-9]|[12]\d|3[01]))?$/i.exec(lines[i]);
  if(!match)continue;
  const weekday=match[1].slice(0,3).toLowerCase();
  let day=Number(match[2]||0),guessed=false;
  for(let j=i+1;j<Math.min(lines.length,i+4);j++){
   if(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)/i.test(lines[j]))break;
   const token=lines[j].replace(/\s/g,"").replace(/[.,]$/,"");
   let value=token;
   if(/^[1-3]\d?\/$/.test(token)){value=token.replace("/","7");guessed=true;}
   if(/^(?:[1-9]|[12]\d|3[01])$/.test(value)){day=Number(value);break;}
  }
  if(weekStart){
   const start=new Date(weekStart+"T12:00:00"),ordinal=dayNames.indexOf(weekday);
   if(!Number.isNaN(start.getTime())&&start.getDay()===0&&ordinal>=0){
    start.setDate(start.getDate()+ordinal);
    const date=isoDate(start.getFullYear(),start.getMonth()+1,start.getDate());
    const agrees=day===start.getDate()&&!guessed;
    found.push({date,weekday,dayRead:day||null,confidence:"high",
      reason:agrees?"Visible week heading, weekday and day agree":
        "Date resolved from observed week heading and weekday; digit OCR was incomplete"});
    continue;
   }
  }
  if(!day){found.push({date:"",weekday,dayRead:null,confidence:"low",
    reason:"Weekday read, but day number missing"});continue;}
  const matched=dateFromObservedWeekday(year,month,day,weekday);
  if(matched)found.push({date:matched.date,weekday,dayRead:day,
    confidence:(guessed||matched.adjacentMonth)?"medium":"high",
    reason:guessed?"Date glyph may be 7; confirm screenshot":
      matched.adjacentMonth?"Weekday and day match a neighboring month":
        "Weekday and date visibly printed"});
  else found.push({date:"",weekday,dayRead:day,confidence:"low",
    reason:"Weekday and day do not match screenshot month; review within visible week"});
 }
 return found.length?found[found.length-1]:null;
}
function parseHeader(text,year,month){
 const raw=clean(text);
 const m="(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)";
 const heading=new RegExp("\\b"+m+"\\.?\\s+(20\\d{2})\\b","i").exec(raw);
 const ix=heading?monthNames.findIndex(n=>heading[1].toLowerCase().startsWith(n)):-1;
 const found=ix>=0;
 const y=found?Number(heading[2]):year,mo=found?ix+1:month;
 const range=new RegExp("\\b"+m+"\\.?\\s+(\\d{1,2})\\s*[-–—]\\s*(?:"+m+"\\.?\\s+)?(\\d{1,2})\\b","i").exec(raw);
 let weekStart="";
 if(range){
  const mi=monthNames.findIndex(n=>range[1].toLowerCase().startsWith(n))+1;
  const next=range[3]?monthNames.findIndex(n=>range[3].toLowerCase().startsWith(n))+1:mi;
  const from=new Date(y,mi-1,Number(range[2]),12);
  let to=new Date(y,next-1,Number(range[4]),12);
  if(to<from)to=new Date(y+(next<mi?1:0),next-1+(next===mi?1:0),Number(range[4]),12);
  if(mi>0&&next>0&&from.getDay()===0&&Math.round((to-from)/86400000)===6)
   weekStart=isoDate(from.getFullYear(),from.getMonth()+1,from.getDate());
 }
 return {year:y,month:mo,fromHeader:found,weekStart};
}

function findCards(imageData,width,height){
 if(!imageData?.data||width<300||height<500)return[];
 const data=imageData.data;
 const points=[Math.round(width*.60),Math.round(width*.77),Math.round(width*.84)];
 // A user may crop a screenshot so the first card begins at the top.
 // The previous 20% cutoff discarded fully visible Sunday cards.
 const yStart=0,yEnd=height;
 const gap=Math.max(8,Math.round(width*.015));
 const minCard=Math.max(85,Math.round(width*.065));
 const cards=[];let begin=-1,last=-1;
 for(let y=yStart;y<yEnd;y++){
  let hits=0;
  for(const x of points){
   const at=(y*width+x)*4,r=data[at],g=data[at+1],b=data[at+2];
   const blue=r>=230&&r<=252&&g>=r+2&&b>=g+1&&b<=255;
   // The selected day uses gray rather than the usual light-blue card.
   const selectedGray=r>=208&&r<=236&&g>=r&&g-r<=7&&b>=g+1&&b-g<=9&&b<=245;
   if(blue||selectedGray)hits++;
  }
  if(hits>=2){if(begin<0)begin=y;last=y;}
  else if(begin>=0&&y-last>gap){
   if(last-begin>=minCard)cards.push({top:begin,bottom:last});
   begin=-1;last=-1;
  }
 }
 if(begin>=0&&last-begin>=minCard)cards.push({top:begin,bottom:last});
 // Misclassified tiny fragments or banners must not create a shift.
 return cards.filter(c=>c.bottom-c.top>minCard).slice(0,20);
}
// A holiday label may separate the weekday from its card by 140+ px.
// Restrict the search to the space since the previous card, including the
// left gutter above the current card.
function dateGutterBounds(card,previous,width,height){
 const previousEnd=previous?previous.bottom+Math.round(width*.012):0;
 return {
  top:Math.max(0,previousEnd,card.top-Math.round(width*.25)),
  bottom:Math.min(height,card.top+Math.round(width*.17))
 };
}
function crop(source,x,y,width,height,scale=1,enhance=false){
 const can=document.createElement("canvas");
 can.width=Math.max(1,Math.round(width*scale));
 can.height=Math.max(1,Math.round(height*scale));
 const ctx=can.getContext("2d",{willReadFrequently:false});
 if(!ctx)throw Error("Could not prepare screenshot crop");
 ctx.fillStyle="#fff";ctx.fillRect(0,0,can.width,can.height);
 if(enhance)ctx.filter="grayscale(100%) contrast(150%)";
 ctx.drawImage(source,x,y,width,height,0,0,can.width,can.height);
 return can;
}
function emptyRow(domain,parsed,dateInfo){
 const random=typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():
    "shift-"+Date.now()+"-"+Math.random().toString(36).slice(2);
 const row=parsed||{id:random,domain,title:domain==="work"?"Work shift":domain==="school"?"Class":"Event",
  date:"",startTime:"",endTime:"",allDay:false,park:domain==="work"?"IOA":"",
  location:"",assignment:"",zoneColor:"",notes:"",breakMinutes:null,
  repeat:"none",weekdays:[],until:""};
 return {...row,date:dateInfo?.date||"",_ocrWeekday:dateInfo?.weekday||"",_ocrDayRead:dateInfo?.dayRead||null,dateConfidence:dateInfo?.confidence||"low",
   confidenceReason:dateInfo?.reason||"Date missing from screenshot — set it before saving",
   estimatedDate:!dateInfo?.date,reviewed:false,_include:dateInfo?.confidence==="high"&&!!dateInfo?.date&&!!row.startTime&&!!row.endTime};
}
function cardRow(cardText,dateInfo,domain,year,month){
 const parser=window.CommandImportParser;
 const time=parser.timeRange(cardText);
 if(!time)return emptyRow(domain,null,dateInfo);
 const date=dateInfo?.date||isoDate(year,month,1);
 const rows=parser.parseText(date+"\n"+cardText,domain,year,month);
 let parsed=rows.find(x=>x.startTime===time.startTime&&x.endTime===time.endTime);
 if(!parsed){
  parsed=parser.timeOnlyRows(cardText,domain)[0]||null;
 }
 return emptyRow(domain,parsed,dateInfo);
}
// When a large multi-line card loses its first line, reread the time line
// independently. The user should not have to supply a shift time that is
// clearly printed on the screenshot.
// Full-screen OCR may be a useful second reading, but it must be matched
// spatially to an actual colored shift card. Never attach a free-floating
// date/time pair from a different section of the calendar.
function recoverCardTimesFromTsv(rows,tsv,originalWidth,scale=1){
 const lines=String(tsv||"").split(/\r?\n/);
 const fields=lines.shift()?.split("\t")||[];
 const index=Object.fromEntries(fields.map((name,i)=>[name,i]));
 if(!["left","top","text","level","block_num","par_num","line_num"].every(k=>index[k]!=null))
   return 0;
 const grouped=new Map();
 for(const line of lines){
  const cells=line.split("\t");
  if(+cells[index.level]!==5)continue;
  const text=clean(cells.slice(index.text).join("\t"));
  const left=Number(cells[index.left]),top=Number(cells[index.top]);
  if(!text||!Number.isFinite(left)||!Number.isFinite(top)||left<originalWidth*scale*.24)continue;
  const key=[cells[index.block_num],cells[index.par_num],cells[index.line_num]].join("|");
  if(!grouped.has(key))grouped.set(key,[]);
  grouped.get(key).push({text,left,top});
 }
 const candidates=[...grouped.values()].map(group=>{
  group.sort((a,b)=>a.left-b.left);
  return {top:group.reduce((a,b)=>a+b.top,0)/group.length,
    line:group.map(word=>word.text).join(" ")};
 }).map(row=>({...row,time:window.CommandImportParser.timeRange(row.line)}))
  .filter(row=>row.time);
 let recovered=0;
 for(const row of rows||[]){
  if(row.startTime&&row.endTime||row._ocrTop==null||row._ocrBottom==null)continue;
  const yMin=(row._ocrTop-8)*scale,yMax=(row._ocrTop+
    Math.min((row._ocrBottom-row._ocrTop)*.45,originalWidth*.19))*scale;
  const matches=candidates.filter(candidate=>candidate.top>=yMin&&candidate.top<=yMax);
  // Two different time ranges in one card region are ambiguous; reject.
  const unique=[...new Map(matches.map(m=>[
   m.time.startTime+"|"+m.time.endTime,m.time])).values()];
  if(unique.length!==1)continue;
  row.startTime=unique[0].startTime;row.endTime=unique[0].endTime;
  if(row._ocrRawCard){
   const parsed=window.CommandImportParser.timeOnlyRows(
     matches[0].line+"\n"+row._ocrRawCard,row.domain)[0];
   if(parsed){
    row.location=row.location||parsed.location||"";
    row.assignment=row.assignment||parsed.assignment||"";
    row.park=row.park||parsed.park||"";
   }
  }
  row._omitFromReview=false;
  row._include=!!row.date&&row.dateConfidence==="high";
  recovered++;
 }
 return recovered;
}
async function focusedTimeText(canvas,card,worker){
 const width=canvas.width,height=canvas.height;
 const x=Math.round(width*.26),right=Math.round(width*.89);
 const top=Math.max(0,card.top-Math.round(width*.008));
 const bottom=Math.min(height,card.top+Math.round(width*.079));
 if(bottom<=top)return "";
 const strip=crop(canvas,x,top,right-x,bottom-top,2,true);
 try{
  try{await worker.setParameters?.({tessedit_pageseg_mode:"7"});}catch{}
  const result=await worker.recognize(strip,{}, {text:true});
  return result?.data?.text||"";
 }finally{
  try{await worker.setParameters?.({tessedit_pageseg_mode:"6"});}catch{}
 }
}
async function readHeader(canvas,worker,year,month){
 try{
  const w=canvas.width,h=canvas.height;
  const top=Math.round(h*.218),bottom=Math.round(h*.327);
  const headerCanvas=crop(canvas,Math.round(w*.035),top,Math.round(w*.72),bottom-top,1.7,true);
  try{await worker.setParameters?.({tessedit_pageseg_mode:"6"});}catch{}
  const result=await worker.recognize(headerCanvas,{}, {text:true});
  return parseHeader(result?.data?.text||"",year,month);
 }catch{
  return {year,month,fromHeader:false,weekStart:""};
 }
}
async function read(file,worker,year,month,domain,onProgress=()=>{},givenHeader=null){
 if(typeof createImageBitmap!=="function"||typeof document==="undefined")return {recognized:false};
 let bitmap;
 try{
  bitmap=await createImageBitmap(file);
  const canvas=document.createElement("canvas");
  canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx)return {recognized:false};
  ctx.drawImage(bitmap,0,0);
  const header=givenHeader||await readHeader(canvas,worker,year,month);
  year=header.year;month=header.month;
  const blocks=findCards(ctx.getImageData(0,0,canvas.width,canvas.height),canvas.width,canvas.height);
  if(!blocks.length)return {recognized:false,header};
  // If a card is already visible above the week header's normal position,
  // the header may belong to the NEXT section of a scrolled calendar.
  // Do not apply that week's dates backwards to a clipped earlier shift.
  if(header.weekStart&&blocks[0].top<canvas.height*.31)header.weekStart="";
  // Only choose this specialized method when there are distinct blue cards
  // typical of the source schedule's UI. Never infer shifts from text alone.
  const rows=[],stats={cards:blocks.length,dates:0,unconfirmed:0,missingTimes:0,clipped:0};
  const heights=blocks.map(c=>c.bottom-c.top).sort((a,b)=>a-b);
  const typicalHeight=heights[Math.floor(heights.length/2)]||0;
  try{await worker.setParameters?.({tessedit_pageseg_mode:"6"});}catch{}
  for(let i=0;i<blocks.length;i++){
   const card=blocks[i],w=canvas.width,h=canvas.height;
   onProgress("Reading shift card "+(i+1)+" of "+blocks.length+"…");
   const left=Math.round(w*.20),right=Math.round(w*.92);
   const cardStart=Math.max(0,card.top-Math.round(w*.015));
   const cardEnd=Math.min(h,card.bottom+Math.round(w*.018));
   const cardCanvas=crop(canvas,left,cardStart,right-left,cardEnd-cardStart);
   const cardResult=await worker.recognize(cardCanvas,{}, {text:true});
   const description=cardResult?.data?.text||"";
   let shiftText=description;
   // The focused read is only needed if the usual multiline OCR loses
   // the time range. Keep the full card for position and area extraction.
   if(!window.CommandImportParser.timeRange(shiftText)){
    let focused=await focusedTimeText(canvas,card,worker);
    if(!window.CommandImportParser.timeRange(focused)){
     // Some iPhone captures lose punctuation under PSM 7; retry a narrower
     // unfiltered line crop in the ordinary line-grouping mode.
     const x=Math.round(w*.275),right=Math.round(w*.88);
     const top=Math.max(0,card.top-Math.round(w*.018));
     const bottom=Math.min(h,card.top+Math.round(w*.100));
     const alternate=crop(canvas,x,top,right-x,bottom-top,2,false);
     try{await worker.setParameters?.({tessedit_pageseg_mode:"6"});}catch{}
     const result=await worker.recognize(alternate,{}, {text:true});
     focused=result?.data?.text||focused;
    }
    if(window.CommandImportParser.timeRange(focused))shiftText=focused+"\n"+description;
   }
   // Date labels align with the top of their own card. Excluding the
   // previous card's label prevents attaching a shift to the wrong day.
   const gutterBounds=dateGutterBounds(card,i?blocks[i-1]:null,w,h);
   const gutterCanvas=crop(canvas,Math.round(w*.075),gutterBounds.top,Math.round(w*.105),
     gutterBounds.bottom-gutterBounds.top,3,true);
   const gutter=await worker.recognize(gutterCanvas,{}, {text:true});
   let dateInfo=observedDay(gutter?.data?.text||"",year,month,header.weekStart);
   if(!dateInfo?.date){
    // Finding "Fri" is not enough: PSM 11 may read the actual "25" as "29".
    // The earlier importer only retried when the weekday was missing, so a
    // recognized weekday plus an invalid digit was never reread.
    for(const mode of ["3","11"]){
     try{
      await worker.setParameters?.({tessedit_pageseg_mode:mode});
      const retry=await worker.recognize(gutterCanvas,{}, {text:true});
      const alt=observedDay(retry?.data?.text||"",year,month,header.weekStart);
      if(alt?.date&&alt.confidence==="high"){dateInfo=alt;break;}
      if(!dateInfo?.weekday&&alt?.weekday)dateInfo=alt;
     }catch{}
    }
    try{await worker.setParameters?.({tessedit_pageseg_mode:"6"});}catch{}
   }
   const row=cardRow(shiftText,dateInfo,domain,year,month);
   // Keep the recognized position text for spatial time recovery without
   // making it enumerable in imported events or user backups.
   Object.defineProperty(row,"_ocrRawCard",{value:description,configurable:true});
   // A partial card clipped by scrolling is not an additional shift.
   // Keep full-size cards with missing time for explicit review.
   if(!row.startTime&&!row.endTime&&typicalHeight>0&&
      card.bottom-card.top<typicalHeight*.55){stats.clipped++;continue;}
   row._ocrCardIndex=i+1;row._ocrWeekStart=header.weekStart||"";
   row._ocrTop=card.top;row._ocrBottom=card.bottom;row._ocrWidth=w;
   rows.push(row);
   if(dateInfo)stats.dates++;
   if(!row._include)stats.unconfirmed++;
   if(!row.startTime||!row.endTime){
    stats.missingTimes++;
    // A date without a time cannot be saved as a shift. Keep this evidence
    // for diagnostics but do not display a blank editable proposal.
    row._omitFromReview=true;
   }
  }
  return {recognized:true,rows,stats,header};
 }finally{bitmap?.close?.();}
}
window.CommandScheduleCardOCR={findCards,observedDay,dateGutterBounds,cardRow,parseHeader,readHeader,recoverCardTimesFromTsv,read};
})();