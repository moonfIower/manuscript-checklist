'use strict';
const {structuralSource}=require('./analyzer');
const DEFAULT_PHASES=[
 ['brainstorming','Brainstorming Phase',[
  ['preliminaries','Preliminaries',''],
  ['reference','Reference sheet',''],
  ['itinerary','Outline','']]],
 ['writing','Writing Phase',[]],
 ['editing','Editing Phase',[['developmental','Developmental editing',''],['line','Line editing',''],['copy','Copyediting','']]],
 ['designing','Designing Phase',[['cover','Book cover',''],['interior','Book interior',''],['proof','Proofreading','']]],
 ['publishing','Publishing Phase',[['query','Querying',''],['publish','Publishing',''],['promote','Promoting','']]]
];
function normalizeProcess(value){
 const base={outlinePreviewOpen:typeof value?.outlinePreviewOpen==='boolean'?value.outlinePreviewOpen:!!value?.outlineNote,previewHeights:Object.fromEntries(Object.entries(value?.previewHeights||{}).filter(([,height])=>typeof height==='number'&&Number.isFinite(height)).map(([key,height])=>[key,Math.max(64,Math.min(1200,height))])),referenceNote:typeof value?.referenceNote==='string'?value.referenceNote:'',outlineNote:typeof value?.outlineNote==='string'?value.outlineNote:'',preliminariesNote:typeof value?.preliminariesNote==='string'?value.preliminariesNote:'',previewOpen:value?.previewOpen===true,previewSections:Object.fromEntries(Object.entries(value?.previewSections||{}).filter(([key,value])=>typeof key==='string'&&value===true))};
 const phases=Array.isArray(value?.phases)?value.phases:DEFAULT_PHASES.map(([id,name,items])=>({id,name,items:items.map(([id,name,description])=>({id,name,description}))}));
 const phaseIds=new Set();base.phases=phases.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.trim()&&!phaseIds.has(p.id)&&phaseIds.add(p.id)).map(p=>{const ids=new Set();return {id:p.id,name:p.name.trim(),icon:typeof p.icon==='string'?p.icon:phaseIcon(p.id),collapsed:p.collapsed===true,items:(Array.isArray(p.items)?p.items:[]).filter(i=>i&&typeof i.id==='string'&&typeof i.name==='string'&&i.name.trim()&&!ids.has(i.id)&&ids.add(i.id)).filter(i=>!(p.id==='writing'&&i.id==='draft'&&i.name==='Word count or chapter goals')).map(i=>({id:i.id,name:i.id==='itinerary'&&i.name==='Itinerary'?'Outline':i.name.trim(),description:typeof i.description==='string'?i.description:'',done:i.done===true}))};});return base;
}
function processFor(profile){return profile.process||(profile.process=normalizeProcess());}
function editPhase(phase,name,lines){
 const names=lines.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),used=new Set(),items=names.map((name,index)=>{let existing=phase.items.find(i=>!used.has(i.id)&&i.name===name);if(!existing){const candidate=phase.items[index];if(candidate&&!used.has(candidate.id)&&!names.includes(candidate.name))existing=candidate;}if(existing){used.add(existing.id);return {...existing,name};}let id='step-'+index;while(used.has(id)||phase.items.some(i=>i.id===id))id+='-new';used.add(id);return {id,name,description:'',done:false};});return {...phase,name:name.trim()||phase.name,items};
}
function connectProcessNote(profile,id,path){const key={preliminaries:'preliminariesNote',reference:'referenceNote',itinerary:'outlineNote'}[id];if(!key)throw Error('Unknown checklist note.');const process=processFor(profile);process[key]=path;if(id==='preliminaries')process.previewOpen=true;if(id==='itinerary')process.outlinePreviewOpen=true;const phase=process.phases.find(p=>p.items.some(i=>i.id===id));if(phase){phase.collapsed=false;phase.items.find(i=>i.id===id).done=true;}return process;}
function connectPreliminaries(profile,path){return connectProcessNote(profile,'preliminaries',path);}
function processBenchmarks(manuscript={}){
 const goals=[];
 if(manuscript.chapterGoal>0)goals.push({label:'Chapters',written:manuscript.chapterCount||0,goal:manuscript.chapterGoal,unit:'chapters'});
 if(manuscript.wordGoal>0)goals.push({label:'Manuscript words',written:manuscript.total||0,goal:manuscript.wordGoal,unit:'words'});
 return goals;
}
function phaseIcon(id){return ({brainstorming:'lightbulb',writing:'file-pen-line',editing:'search',designing:'book',publishing:'book-open'})[id]||'list-checks';}
function writingPhaseItems(phase,benchmarks=[]){return phase.id==='writing'&&!phase.items.length?{benchmarks,manual:[]}:{benchmarks:[],manual:phase.items};}
function phaseProgress(phase,benchmarks=[]){const rows=writingPhaseItems(phase,benchmarks),items=[...rows.benchmarks.map(g=>g.written>=g.goal),...rows.manual.map(i=>i.done)],completed=items.filter(Boolean).length;return {completed,total:items.length,complete:items.length>0&&completed===items.length};}

function noteSections(text,mode){
 const visible=structuralSource(text).replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g,m=>m.replace(/[^\r\n]/g,' ')),masked=visible.split(/\r?\n/),sections=[],counts=new Map();let lineIndex=0;
 const outlineLevel=mode==='outline'?Math.min(7,...masked.map(line=>/^ {0,3}(#{1,6})\s+/.exec(line)?.[1].length).filter(Boolean)):0;
 const begin=(title,kind,from,bodyFrom)=>{const identity=JSON.stringify([kind,title.toLowerCase()]),occurrence=counts.get(identity)||0;counts.set(identity,occurrence+1);sections.push({title:title===title.toUpperCase()?title[0]+title.slice(1).toLowerCase():title,identity,key:JSON.stringify(mode==='outline'?['outline',identity,occurrence]:[identity,occurrence]),from,bodyFrom});};
 for(const line of text.matchAll(/([^\n]*)(?:\n|$)/g)){if(!line[0])break;const raw=line[1].replace(/\r$/,''),shown=masked[lineIndex++]||'',bold=/^\s*\*\*([^*\n]+?)(?::\*\*|\*\*:)[ \t]*(.*)$/.exec(shown),heading=/^ {0,3}#{1,6}\s+(.+?)\s*#*[ \t]*$/.exec(shown);
  if(bold&&mode!=='outline'){const actual=/^\s*\*\*([^*\n]+?)(?::\*\*|\*\*:)[ \t]*(.*)$/.exec(raw);begin(actual[1].replace(/:$/,'').trim(),'bold',line.index,line.index+raw.length-actual[2].length);}
  else if(heading&&(mode!=='outline'||/^ {0,3}(#{1,6})\s+/.exec(shown)[1].length===outlineLevel))begin(heading[1].trim(),'heading',line.index,line.index+line[0].length);
  else if(!sections.length&&shown.trim())begin('Notes','intro',line.index,line.index);
 }
 return sections.map((section,index)=>{const to=sections[index+1]?.from??text.length,body=text.slice(section.bodyFrom,to);return {...section,sourceType:mode,to,raw:text.slice(section.from,to),matchingCount:counts.get(section.identity),markdown:body.trim()};});
}
function preliminariesSections(text){return noteSections(text,'preliminaries');}
function outlineSections(text){return noteSections(text,'outline');}
function updatePreliminarySection(text,expected,markdown){
 if(typeof markdown!=='string')throw Error('Enter notes for this preliminary.');
 const current=(expected.sourceType==='outline'?outlineSections(text):preliminariesSections(text)).find(section=>section.key===expected.key);
 if(!current||current.matchingCount!==expected.matchingCount)throw Error((expected.sourceType==='outline'?'This outline section':'This preliminary')+' was moved or renamed. Reopen its card before saving.');
 if(markdown===expected.markdown)return text;
 if(current.raw!==expected.raw)throw Error((expected.sourceType==='outline'?'This outline section':'This preliminary')+' changed while you were editing. Your draft is kept here; reopen the card to use the latest note.');
 const eol=text.includes('\r\n')?'\r\n':'\n',body=text.slice(current.bodyFrom,current.to),leading=/^(?:[ \t]*\r?\n)*/.exec(body)[0],rest=body.slice(leading.length),trailing=/(?:\r?\n[ \t]*)*$/.exec(rest)[0],notes=markdown.replace(/\r?\n/g,eol).trim();
 let replacement=notes?leading+notes+trailing:body.replace(/[^\r\n]/g,'');
 if(notes&&current.to<text.length&&!replacement.endsWith('\n'))replacement+=eol+eol;
 return text.slice(0,current.bodyFrom)+replacement+text.slice(current.to);
}
const PHASE_WEIGHTS={brainstorming:15,writing:35,editing:30,designing:10,publishing:10};
function processScore(process,manuscript={}){
 const benchmarks=processBenchmarks(manuscript),phases=process.phases||[];let earned=0,weight=0,completed=0,stepsComplete=0,stepsTotal=0;
 for(const phase of phases){const rows=writingPhaseItems(phase,benchmarks),values=[...rows.benchmarks.map(g=>Math.max(0,Math.min(1,g.written/g.goal))),...rows.manual.map(i=>i.done?1:0)],w=PHASE_WEIGHTS[phase.id]??10,fraction=values.length?values.reduce((a,b)=>a+b,0)/values.length:0;earned+=fraction*w;weight+=w;const progress=phaseProgress(phase,benchmarks);stepsComplete+=progress.completed;stepsTotal+=progress.total;if(phaseProgress(phase,benchmarks).complete)completed++;}
 const percent=weight?Math.max(0,Math.min(100,earned/weight*100)):0;return {percent,completed,total:phases.length,stepsComplete,stepsRemaining:stepsTotal-stepsComplete};
}
module.exports={phaseIcon,processScore,PHASE_WEIGHTS,outlineSections,updatePreliminarySection,writingPhaseItems,processBenchmarks,phaseProgress,connectProcessNote,DEFAULT_PHASES,normalizeProcess,processFor,editPhase,connectPreliminaries,preliminariesSections};
