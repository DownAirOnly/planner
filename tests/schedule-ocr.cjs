// Regression tests use synthetic schedules; never commit real employee screenshots.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const window={};
const context={window,console};
vm.createContext(context);
for(const name of ["schedule-import.js","schedule-card-ocr.js"])
 vm.runInContext(fs.readFileSync(path.join(__dirname,"..",name),"utf8"),context);
const parser=window.CommandImportParser,ocr=window.CommandScheduleCardOCR;
const labels=[
 ["Sun\n30","2025-03-30"],["Mon\n31","2025-03-31"],
 ["Tue\n1","2025-04-01"],["Fri\n4","2025-04-04"],["Sat\n5","2025-04-05"]
];
for(const [label,want] of labels)
 assert.equal(ocr.observedDay(label,2025,3)?.date,want);
assert.equal(ocr.observedDay("Thu\n4",2025,3)?.date,"");
assert.equal(ocr.observedDay("Thu\n4",2025,3)?.confidence,"low");
assert.equal(ocr.observedDay("Sat\n1",2021,12)?.date,"2022-01-01");
const raw=`March 2025
March 30 - April 05
Sun
30
8:00 AM-4:00 PM
IOA/Lost/Lead
Mon
31
8:00 AM-4:00 PM
IOA/Lost/Lead
Tue
1
9:00 AM-5:00 PM
IOA/Rescue/Attnd-Park
Fri
4
2:00 PM-10:00 PM
IOA/Lost/Lead
Sat
5
2:00 PM-10:00 PM
IOA/Lost/Lead`;
const rows=parser.parseText(raw,"work",2025,3);
assert.deepEqual(Array.from(rows,r=>r.date),labels.map(([,d])=>d));
assert.equal(rows[2].location,"Rescue");
assert.equal(parser.reconcileRows([...rows,...rows],"work").length,5);
const width=400,height=1500,rgba=new Uint8ClampedArray(width*height*4);
rgba.fill(255);
for(const [start,end,rgb] of [[350,555,[245,249,252]],[650,855,[226,230,233]],[950,1155,[245,249,252]]])
 for(let y=start;y<end;y++)for(const x of [240,308,336]){
  const off=(y*width+x)*4;
  for(let channel=0;channel<3;channel++)rgba[off+channel]=rgb[channel];
 }
assert.equal(ocr.findCards({data:rgba},width,height).length,3);
const row=(date,time,id)=>({domain:"work",date,
 startTime:time.split("|")[0],endTime:time.split("|")[1],
 dateConfidence:date?"high":"low",estimatedDate:!date,id});
const a=[row("2025-03-30","08:00|16:00","a1"),
 row("2025-03-31","08:00|16:00","a2"),
 row("","14:00|22:00","a3"),row("","14:00|22:00","a4")];
const b=[row("2025-03-31","08:00|16:00","b1"),
 row("2025-04-04","14:00|22:00","b2"),
 row("2025-04-05","14:00|22:00","b3")];
const dedup=parser.reduceOverlappingCardUnknowns([a,b]);
assert(!dedup.has(a[2])&&!dedup.has(a[3]));
const c=[row("2025-03-31","08:00|16:00","c1"),
 row("","14:00|22:00","c2"),row("","14:00|22:00","c3")];
const kept=parser.reduceOverlappingCardUnknowns([a,c]);
assert.equal([...kept].filter(r=>r.startTime==="14:00").length,2);
// A misread "Fri 11" -> "Fri 1" must not become January 1 merely
// because both days are Fridays. Keep its time as an unconfirmed candidate.
const complete=(date,startTime,endTime,dateConfidence="high",reason="")=>({
 domain:"work",date,startTime,endTime,dateConfidence,
 confidenceReason:reason,estimatedDate:false,_include:true
});
const questionable=[
 complete("2026-12-06","13:15","20:30"),
 complete("2026-12-12","15:45","02:00"),
 complete("2027-01-01","16:15","02:00","medium","Weekday and day visibly match the neighboring month")
];
const screened=parser.verifyNeighboringMonth(questionable,2026,12);
assert.equal(screened.accepted.length,2);
assert.equal(screened.rejected.length,1);
assert.equal(screened.rejected[0].date,"");
assert.equal(screened.rejected[0].startTime,"16:15");
assert.equal(ocr.observedDay("Fri\n1",2026,12)?.confidence,"medium");
// Legitimate Nov–Dec weeks must still remain eligible without retyping.
const rollover=parser.verifyNeighboringMonth([
 complete("2026-11-29","13:30","20:30"),
 complete("2026-11-30","13:30","20:30"),
 complete("2026-12-04","15:45","02:00","medium","Weekday and day visibly match the neighboring month")
],2026,11);
assert.equal(rollover.rejected.length,0);
assert(rollover.accepted.every(row=>row.dateConfidence==="high"));
// The screenshot says December even when Command was last showing November.
const head=ocr.parseHeader("December 2026\nDecember 06 – 12",2026,11);
assert.equal(head.month,12);
assert.equal(head.weekStart,"2026-12-06");
assert.equal(ocr.observedDay("Tue\n3",2026,12,head.weekStart)?.date,"2026-12-08");
assert.equal(ocr.observedDay("Fri\n1",2026,12,head.weekStart)?.date,"2026-12-11");
assert.equal(ocr.observedDay("Mon 7",2026,12,head.weekStart)?.date,"2026-12-07");
// When the week heading is clipped, two other dated shifts can establish
// that the same Friday card belongs to December 11, not January 1.
const card=(index,day,date,startTime,endTime,confidence="high")=>({
 _ocrCardIndex:index,_ocrWeekday:day,_ocrDayRead:null,
 date,domain:"work",startTime,endTime,dateConfidence:confidence,
 estimatedDate:!date,_include:!!date
});
const weekCards=[
 card(1,"mon","2026-12-07","13:15","20:30"),
 card(2,"tue","2026-12-08","12:45","20:00"),
 card(3,"fri","2027-01-01","16:15","02:00","medium"),
 card(4,"sat","2026-12-12","15:45","02:00"),
 card(5,"fri","2027-01-01","16:15","02:00","medium")
];
const repaired=parser.stabilizeCardWeeks([weekCards]);
assert.equal(repaired.length,1);
assert.equal(weekCards[2].date,"2026-12-11");
assert.equal(weekCards[4].date,"2027-01-01"); // unbracketed later section
// v42.6: use spatial TSV evidence within the real card's vertical band;
// a full-page date/time guess by itself is never a new colored-card shift.
const tsvHeader="level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext";
function tsvLine(tokens,y,block=1){
 return tokens.map((value,i)=>[
 5,1,block,1,1,i+1,370+i*94,y,85,30,97,value].join("\t")).join("\n");
}
const monday={
 domain:"work",date:"2026-12-07",dateConfidence:"high",
 startTime:"",endTime:"",assignment:"",location:"",park:"",
 _ocrTop:1335,_ocrBottom:1658,_ocrWidth:1320,_include:false,
 _ocrCardIndex:2,_ocrWeekday:"mon",_ocrWeekStart:"2026-12-06",
 _omitFromReview:true
};
Object.defineProperty(monday,"_ocrRawCard",{value:"IOA/Lost Lead/Lead Attnd-Park"});
const knownCard={...monday,date:"2026-12-06",startTime:"13:15",endTime:"20:30",
 _ocrCardIndex:1,_ocrWeekday:"sun",_include:true,_omitFromReview:false};
const tsv=tsvHeader+"\n"+tsvLine(["1:15","PM","-","8:30","PM"],1370);
assert.equal(ocr.recoverCardTimesFromTsv([monday],tsv,1320,1),1);
assert.equal(monday.startTime,"13:15");
assert.equal(monday.endTime,"20:30");
assert.equal(monday.assignment,"lead");
assert.equal(monday.location,"Lost Continent");
assert.equal(monday._include,true);
const outside={...monday,date:"2026-12-11",startTime:"",endTime:"",
 _ocrTop:2000,_ocrBottom:2300};
assert.equal(ocr.recoverCardTimesFromTsv([outside],tsv,1320,1),0);
const tuesday={...knownCard,date:"2026-12-08",startTime:"12:45",endTime:"20:00",
 _ocrCardIndex:3,_ocrWeekday:"tue"};
const friday={...knownCard,date:"2026-12-11",startTime:"16:15",endTime:"02:00",
 _ocrCardIndex:4,_ocrWeekday:"fri"};
const sat={...knownCard,date:"2026-12-12",startTime:"15:45",endTime:"02:00",
 _ocrCardIndex:4,_ocrWeekday:"sat",_ocrWeekStart:""};
const mergedCards=parser.reconcileRows(
 [knownCard,monday,tuesday,friday,tuesday,friday,sat],"work");
assert.deepEqual(Array.from(mergedCards,row=>row.date),[
 "2026-12-06","2026-12-07","2026-12-08","2026-12-11","2026-12-12"]);
// v42.7: incomplete card readings must not become extra shifts when the
// dated version of that exact weekday/time is already confirmed for the week.
const weekKnown=(date,from,until,image,weekday,location="Lost Continent",assignment="lead")=>({
 domain:"work",date,startTime:from,endTime:until,dateConfidence:"high",
 estimatedDate:false,_ocrImageIndex:image,_ocrWeekday:weekday,
 location,assignment
});
const weekUnknown=(from,until,image,weekday,location="Lost Continent",assignment="lead")=>({
 domain:"work",date:"",startTime:from,endTime:until,dateConfidence:"low",
 _ocrImageIndex:image,_ocrWeekday:weekday,location,assignment
});
const firstCapture=[
 weekKnown("2025-03-30","13:15","20:30",0,"sun"),
 weekKnown("2025-03-31","13:15","20:30",0,"mon"),
 weekKnown("2025-04-01","12:45","20:00",0,"tue","Hogsmeade Village","support"),
 weekUnknown("16:15","02:00",0,"fri")
];
const secondCapture=[
 weekKnown("2025-04-01","12:45","20:00",1,"tue","Hogsmeade Village","support"),
 weekKnown("2025-04-04","16:15","02:00",1,"fri"),
 weekKnown("2025-04-05","15:45","02:00",1,"sat")
];
const verified=parser.reconcileRows(
 [...firstCapture,...secondCapture].filter(row=>row.date),"work");
assert.equal(verified.length,5);
const pendingCards=[
 weekUnknown("12:45","20:00",1,"tue","Hogsmeade Village","support"),
 weekUnknown("16:15","02:00",0,"fri"),
 weekUnknown("16:15","02:00",1,"fri"),
 weekUnknown("13:15","20:30",1,"wed"), // different actual weekday
 weekUnknown("16:15","02:00",2,"fri"), // different calendar week
 weekUnknown("16:15","02:00",1,"fri","Lost Continent","detail") // different job
];
const cleanup=parser.suppressCoveredCardGhosts(
 pendingCards,verified,[firstCapture,secondCapture],[
 {year:2025,month:3,weekStart:"2025-03-30"},
 {year:2025,month:4,weekStart:""},
 {year:2025,month:4,weekStart:"2025-04-06"}]);
assert.equal(cleanup.suppressed,3);
assert.equal(cleanup.rows.length,3);
assert.equal(cleanup.rows[0]._ocrWeekday,"wed");
assert.equal(cleanup.rows[1]._ocrImageIndex,2);
assert.equal(cleanup.rows[2].assignment,"detail");
// v42.8: cropped screenshots may begin with a complete card just 30px
// below the top edge; holiday/event labels can separate weekday and card.
function syntheticBands(width,height,ranges){
 const image=new Uint8ClampedArray(width*height*4);
 image.fill(255);
 for(const [top,bottom] of ranges){
  for(let y=top;y<bottom;y++)for(const x of [
   Math.round(width*.60),Math.round(width*.77),Math.round(width*.84)]){
   const at=(y*width+x)*4;
   image[at]=245;image[at+1]=249;image[at+2]=252;
  }
 }
 return {data:image};
}
const croppedFirst=ocr.findCards(syntheticBands(1320,1250,[
 [33,354],[454,774],[874,1162]]),1320,1250);
const croppedSecond=ocr.findCards(syntheticBands(1320,960,[
 [186,506],[604,893]]),1320,960);
assert.equal(croppedFirst.length,3); // previous code lost first one
assert.equal(croppedFirst[0].top,33);
assert.equal(croppedSecond.length,2);
const gutterTests=[
 [ocr.dateGutterBounds(croppedFirst[0],null,1320,1250),45],
 [ocr.dateGutterBounds(croppedFirst[1],croppedFirst[0],1320,1250),470],
 [ocr.dateGutterBounds(croppedFirst[2],croppedFirst[1],1320,1250),900],
 // Date label located above a holiday annotation and the first card
 [ocr.dateGutterBounds(croppedSecond[0],null,1320,960),80],
 [ocr.dateGutterBounds(croppedSecond[1],croppedSecond[0],1320,960),623]
];
for(const [bounds,visibleLabelY] of gutterTests){
 assert(bounds.top<=visibleLabelY,"left-gutter scan omitted visible date");
 assert(bounds.bottom>=visibleLabelY,"left-gutter scan ended before visible date");
}
const holiday=ocr.observedDay("Fri\n25",2026,12);
assert.equal(holiday?.date,"2026-12-25");
assert.equal(holiday?.confidence,"high");
const holidayRow=ocr.cardRow("9:00 AM-5:00 PM\nIOA/Lost Lead/Lead Attnd-Park",
 holiday,"work",2026,12);
assert.equal(holidayRow._include,true);
assert.equal(holidayRow.startTime,"09:00");
assert.equal(holidayRow.endTime,"17:00");
// v42.9: The Christmas Day card can retain "Fri" and the complete time
// while its "25" is read as only "5". Four other cards confirm one week.
const q=(weekday,date,index,image,readDay=null,startTime="14:00",endTime="22:30")=>({
 domain:"work",_ocrWeekday:weekday,_ocrCardIndex:index,_ocrImageIndex:image,
 _ocrDayRead:readDay,date,startTime,endTime,
 dateConfidence:date?"high":"low",estimatedDate:!date,_include:!!date
});
const sourceA=[
 q("sun","2026-12-20",1,0),
 q("mon","2026-12-21",2,0),
 q("tue","2026-12-22",3,0,22,"14:30","22:00")
];
const sourceB=[
 q("fri","",1,1,5),
 q("sat","2026-12-26",2,1,26,"14:30","23:30")
];
const recoveredWeek=parser.resolveMissingCardDatesFromWeek(
 [sourceA,sourceB],[{weekStart:""},{weekStart:""}]);
assert.equal(recoveredWeek.length,1);
assert.equal(sourceB[0].date,"2026-12-25");
assert.equal(sourceB[0].dateConfidence,"high");
assert.equal(sourceB[0]._include,true);
assert.equal(parser.reconcileRows([...sourceA,...sourceB],"work").length,5);
// A card below Saturday, an incompatible printed digit, a conflicting
// week heading, or a missing weekday must not be automatically dated.
const unsafe=[
 [q("sat","2026-12-26",1,1),q("fri","",2,1,5)],
 [q("fri","",1,1,17),q("sat","2026-12-26",2,1)],
 [q("fri","",1,1,5),q("sat","2026-12-26",2,1)],
 [q("","",1,1,5),q("sat","2026-12-26",2,1)]
];
for(let i=0;i<unsafe.length;i++){
 const contexts=[{weekStart:""},{weekStart:i===2?"2026-12-27":""}];
 assert.equal(parser.resolveMissingCardDatesFromWeek([sourceA,unsafe[i]],contexts).length,0);
}
// v43: The Christmas gutter in the supplied screenshot is visibly "Fri 25".
// A different OCR page-segmentation mode can instead read "Fri 29".
// The old verifier rejected the entire shift because 29 disagrees with 25.
const glitch=(dayValue,index=1)=>q("fri","",index,1,dayValue,"14:00","22:30");
const adjacentSaturday=q("sat","2026-12-26",2,1,26,"14:30","23:30");
const misread=glitch(29);
assert.equal(ocr.observedDay("Fri\n29",2026,12)?.date,"");
const recoveredSlip=parser.resolveMissingCardDatesFromWeek(
 [sourceA,[misread,adjacentSaturday]],[{weekStart:""},{weekStart:""}]);
assert.equal(recoveredSlip.length,1);
assert.equal(misread.date,"2026-12-25");
assert.equal(misread._include,true);
assert.equal(parser.reconcileRows([...sourceA,misread,adjacentSaturday],"work").length,5);
// A completely conflicting day, or no consecutive dated neighboring card,
// must stay unselected even with other dates in the same week.
assert.equal(parser.resolveMissingCardDatesFromWeek(
 [sourceA,[glitch(17),adjacentSaturday]],[{},{}]).length,0);
assert.equal(parser.resolveMissingCardDatesFromWeek(
 [sourceA,[glitch(29),q("sat","2026-12-26",3,1,26,"14:30","23:30")]],[{},{}]).length,0);
console.log("Schedule OCR: cropped card/holiday geometry, cross-month dates, verified-week recovery, and duplicate safeguards passed.");
