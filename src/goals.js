'use strict';
const {localDay}=require('./daily');
const PERIODS=[['daily','Today'],['weekly','This week'],['monthly','This month'],['yearly','This year']];
const DAYS=[['Mon','Monday'],['Tue','Tuesday'],['Wed','Wednesday'],['Thu','Thursday'],['Fri','Friday'],['Sat','Saturday'],['Sun','Sunday']];
const target=value=>Number.isSafeInteger(value)&&value>=0?value:0;
function normalizeWritingGoals(value={}){
 value=value&&typeof value==='object'?value:{};const days=value.days&&typeof value.days==='object'?value.days:{};
 return {words:Object.fromEntries(PERIODS.map(([period])=>[period,target(value.words?.[period])])),days:{mode:['off','fixed','flexible'].includes(days.mode)?days.mode:'off',selected:[...new Set((Array.isArray(days.selected)?days.selected:[]).filter(n=>Number.isInteger(n)&&n>=0&&n<7))].sort((a,b)=>a-b),target:Number.isInteger(days.target)&&days.target>=1&&days.target<=7?days.target:4}};
}
function effectiveWritingGoals(store,profile,meta={}){
 const goals=normalizeWritingGoals(store.writingGoals);
 for(const [period] of PERIODS)goals.words[period]=benchmarkGoal(meta[period+'_word_goal'],goals.words[period]);
 const selected=Array.isArray(meta.writing_days)?meta.writing_days:typeof meta.writing_days==='string'?meta.writing_days.split(','):null;
 if(selected&&selected.length){const indices=selected.map(value=>DAYS.findIndex(([short,name])=>[short.toLowerCase(),name.toLowerCase()].includes(String(value).trim().toLowerCase())));if(indices.every(n=>n>=0))goals.days={...goals.days,mode:'fixed',selected:[...new Set(indices)].sort((a,b)=>a-b)};}
 const count=benchmarkGoal(meta.writing_days_per_week,-1);
 if(count>=0&&count<=7)goals.days={...goals.days,mode:count===0?'off':'flexible',suggested:goals.days.mode==='fixed'?goals.days.selected:[],target:count||goals.days.target};
 return goals;
}
function manuscriptTemplate(store){return `---
content_type: manuscript
word_count: 0
word_goal: ${store.defaultWordGoal}
# Blank goals inherit plugin settings; 0 disables optional goals.
chapter_goal:
chapter_word_goal:
daily_word_goal:
weekly_word_goal:
monthly_word_goal:
yearly_word_goal:
# Optional suggested days, e.g. [Monday, Wednesday, Thursday].
writing_days:
# Optional weekly day target (0–7). Overrides the number of suggested days.
writing_days_per_week:
---

${'#'.repeat(store.chapterHeadingLevel||2)} Chapter 1

`;}

function periodBounds(period,date=new Date()){
 const y=date.getFullYear(),m=date.getMonth(),d=date.getDate(),day=(year,month,number)=>new Date(year,month,number,12);let start,end;
 if(period==='daily'){start=day(y,m,d);end=day(y,m,d+1);}
 else if(period==='weekly'){start=day(y,m,d-((date.getDay()+6)%7));end=day(start.getFullYear(),start.getMonth(),start.getDate()+7);}
 else if(period==='monthly'){start=day(y,m,1);end=day(y,m+1,1);}
 else if(period==='yearly'){start=day(y,0,1);end=day(y+1,0,1);}
 else throw Error('Unknown writing goal period.');
 return {start:localDay(start),end:localDay(end)};
}
function validDay(key){if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return false;const date=new Date(key+'T12:00:00');return Number.isFinite(date.getTime())&&localDay(date)===key;}
function writingGoalStats(history,config,date=new Date()){
 const goals=normalizeWritingGoals(config),today=localDay(date),entries=Object.entries(history||{}).filter(([day,n])=>validDay(day)&&day<=today&&Number.isSafeInteger(n)&&n>=0),totals=new Map(entries);
 const words=PERIODS.filter(([period])=>goals.words[period]>0).map(([period,label])=>{const {start,end}=periodBounds(period,date),written=entries.reduce((sum,[day,n])=>sum+(day>=start&&day<end?n:0),0),goal=goals.words[period];return {period,label,written,goal,percent:Math.floor(written/goal*100),fill:Math.min(100,written/goal*100),complete:written>=goal};});
 const week=periodBounds('weekly',date),anchor=new Date(week.start+'T12:00:00'),days=DAYS.map(([label,name],index)=>{const day=new Date(anchor.getFullYear(),anchor.getMonth(),anchor.getDate()+index,12),key=localDay(day);return {key,index,label,name,written:totals.get(key)||0,complete:(totals.get(key)||0)>0,planned:goals.days.mode!=='off'&&(goals.days.mode==='fixed'?goals.days.selected:config?.days?.suggested||[]).includes(index),today:key===today};});
 const count=days.filter(d=>d.complete).length,goal=goals.days.mode==='fixed'?goals.days.selected.length:goals.days.target,completed=count;
 return {words,days:{mode:goals.days.mode,items:days,count,goal,completed,complete:goal>0&&completed>=goal}};
}
function benchmarkGoal(value,fallback){if(typeof value!=='number'&&typeof value!=='string')return fallback;const text=String(value).trim();if(!text)return fallback;const n=Number(text.replace(/,/g,''));return Number.isSafeInteger(n)&&n>=0?n:fallback;}
module.exports={manuscriptTemplate,benchmarkGoal,PERIODS,DAYS,normalizeWritingGoals,effectiveWritingGoals,periodBounds,writingGoalStats};
