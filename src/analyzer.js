"use strict";
const {validRange}=require('./support');
const TYPES = ['character','setting','vocabulary'];
const DEFAULT_TYPES=[
 {id:'character',name:'Characters',icon:'user',color:'#45a86b'},
 {id:'setting',name:'Settings',icon:'map-pin',color:'#488bd6'},
 {id:'vocabulary',name:'Vocabulary',icon:'book-open',color:'#c7a62a'}
];
function progressColor(percent){return percent>=100?'#6c9275':percent>=75?'#a6b894':percent>=50?'#c3b578':percent>=25?'#c39977':'#b78181';}
function colorStyle(color){return `background-color:${color}40`;}
const ICONS={'user':'Person','map-pin':'Location','book-open':'Book','feather':'Feather','sparkles':'Magic','swords':'Swords','castle':'Castle','leaf':'Leaf','tag':'Tag','globe':'World','earth':'Earth'};
const LEGACY_ICONS={'👤':'user','📍':'map-pin','📖':'book-open','🐉':'feather','✨':'sparkles','⚔️':'swords','🏰':'castle','🌿':'leaf','◆':'tag'};
function registerAvailableIcons(ids){for(const icon of ids||[])if(typeof icon==='string'&&/^[a-z0-9-]+$/.test(icon))ICONS[icon]??=icon.replace(/^lucide-/, '').replace(/-/g,' ');}
function neutralIcon(icon){return Object.hasOwn(ICONS,icon)?icon:LEGACY_ICONS[icon]||'tag';}
function parseAliases(value){return typeof value==='string'?value.split(/[,\r\n]+/):[];}
function normalizeAliases(term,aliases){
 const seen=new Set([term.trim().toLocaleLowerCase()]);
 return (Array.isArray(aliases)?aliases:[]).filter(a=>typeof a==='string').map(a=>a.trim()).filter(a=>{const key=a.toLocaleLowerCase();if(!a||seen.has(key))return false;seen.add(key);return true;});
}
function editElement(profile,entry,term,aliases,type=entry.type){
 if(!profile.types.some(t=>t.id===type))return 'Choose a valid story element type.';
 term=term.trim();
 if(!term)return 'Enter a story element name.';
 if(!profile.elements.includes(entry))return 'This story element is no longer in the library.';
 if(profile.elements.some(e=>e!==entry&&e.type===type&&e.term.toLocaleLowerCase()===term.toLocaleLowerCase()))return 'That name already exists in this category.';
 entry.type=type;entry.term=term;entry.aliases=normalizeAliases(term,aliases);return null;
}
function deleteCategory(config,id){
 if(!config.types.some(type=>type.id===id))return false;
 config.types=config.types.filter(type=>type.id!==id);
 config.elements=config.elements.filter(entry=>entry.type!==id);
 delete config.categories[id];
 return true;
}
function reorderElement(profile,entry,before){
 if(!profile.elements.includes(entry)||(before&&(!profile.elements.includes(before)||before.type!==entry.type))||entry===before)return false;
 const next=profile.elements.filter(item=>item!==entry);
 if(before)next.splice(next.indexOf(before),0,entry);
 else {let index=-1;next.forEach((item,i)=>{if(item.type===entry.type)index=i;});next.splice(index+1,0,entry);}
 if(next.every((item,i)=>item===profile.elements[i]))return false;profile.elements=next;return true;
}
function reorderCategory(profile,id,beforeId=null){
 const item=profile.types.find(type=>type.id===id);if(!item||id===beforeId||(beforeId&&!profile.types.some(type=>type.id===beforeId)))return false;
 const next=profile.types.filter(type=>type!==item),index=beforeId?next.findIndex(type=>type.id===beforeId):next.length;next.splice(index,0,item);
 if(next.every((type,i)=>type===profile.types[i]))return false;profile.types=next;return true;
}
function moveElement(profile,entry,type,before=null){
 if(!profile.elements.includes(entry)||!profile.types.some(t=>t.id===type)||(before&&(!profile.elements.includes(before)||before.type!==type)))return 'Choose a valid destination category.';
 if(profile.elements.some(e=>e!==entry&&e.type===type&&e.term.toLocaleLowerCase()===entry.term.toLocaleLowerCase()))return 'That category already has an element with this name.';
 entry.type=type;reorderElement(profile,entry,before);profile.categoryCollapsed[type]=false;return null;
}
function referenceParts(value){const link=noteLink(value),at=link.indexOf('#');return at<0?{note:link,section:''}:{note:link.slice(0,at),section:link.slice(at+1)};}
function referenceLink(note,section){const current=referenceParts(note),heading=typeof section==='string'?section.trim().replace(/^#/, ''):'';return noteLink(current.note+((heading||current.section)?'#'+(heading||current.section):''));}
function noteLink(value){
 if(typeof value!=='string')return '';let link=value.trim().replace(/^\[\[|\]\]$/g,'').split('|')[0].trim();
 return /[:\r\n]/.test(link)?'':link;
}
function imagePath(value){
 if(typeof value!=='string')return '';const path=value.trim().replace(/^!\[\[|^\[\[|\]\]$/g,'').split('|')[0].trim();
 return !/[:\r\n#]/.test(path)&&/\.(?:png|jpe?g|webp|gif|avif|svg|bmp|tiff?|ico|heic|heif|apng)$/i.test(path)?path:'';
}
function settings(data = {}) {
 data = data && typeof data === 'object' ? data : {};
 const goal = Number(data.goal);
 const seen=new Set();
 const types=(Array.isArray(data.types)?data.types:DEFAULT_TYPES).filter(t=>t&&typeof t.id==='string'&&/^[a-z0-9-]+$/.test(t.id)&&typeof t.name==='string'&&t.name.trim()).filter(t=>{if(seen.has(t.id))return false;seen.add(t.id);return true;}).map(t=>({id:t.id,name:t.name.trim(),icon:neutralIcon(t.icon),color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#488bd6'}));
 if(!types.length&&Array.isArray(data.types)&&data.types.length)types.push(...DEFAULT_TYPES.map(t=>({...t})));
 const ids=types.map(t=>t.id);
 return {goal: Number.isSafeInteger(goal) && goal > 0 ? goal : 80000,
 pinnedPath: typeof data.pinnedPath === 'string' ? data.pinnedPath : '',
 highlight: data.highlight !== false, types,
 categoryCollapsed:Object.fromEntries(ids.map(id=>[id,data.categoryCollapsed?.[id]===true])),
 dailyWords:Object.fromEntries(Object.entries(data.dailyWords&&typeof data.dailyWords==='object'?data.dailyWords:{}).filter(([day,n])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isSafeInteger(n)&&n>=0)),
 collapsed:{preliminaries:data.collapsed?.preliminaries===true,outline:data.collapsed?.outline===true,process:data.collapsed?.process===true,checks:data.collapsed?.checks===true,chapters:data.collapsed?.chapters===true,story:data.collapsed?.story===true},
 categories: Object.fromEntries(ids.map(t=>[t,data.categories?.[t] !== false])),
 elements: Array.isArray(data.elements) ? data.elements.filter(e=>e && ids.includes(e.type) && typeof e.term==='string' && e.term.trim()).map(e=>({term:e.term.trim(),aliases:normalizeAliases(e.term,e.aliases),type:e.type,icon:e.icon?neutralIcon(e.icon):null,description:typeof e.description==='string'?e.description:'',descriptionHeight:Math.max(64,Math.min(1200,Number(e.descriptionHeight)||80)),image:imagePath(e.image),noteLink:noteLink(e.noteLink),enabled:e.enabled!==false})) : []};
}
// Profiles are keyed by full vault-relative note paths, never note titles.
function storeSettings(data,legacyPath=''){
 data=data&&typeof data==='object'?data:{};
 const store={keepOpenPath:typeof data.keepOpenPath==='string'&&data.keepOpenPath.endsWith('.md')?data.keepOpenPath:'',assignmentVersion:1,assigned:Object.create(null),wordRange:validRange(data.wordRange,[70000,100000,5000]),schemaVersion:2,pinnedPath:typeof data.pinnedPath==='string'?data.pinnedPath:'',profiles:Object.create(null)};
 if(data.schemaVersion===2){
  for(const [path,value] of Object.entries(data.profiles||{}))if(path.endsWith('.md'))store.profiles[path]=settings(value);
  if(data.pendingLegacy)store.pendingLegacy=settings(data.pendingLegacy);
 }else if(Object.keys(data).length){
  const path=store.pinnedPath||legacyPath;
  if(path)store.profiles[path]=settings(data);else store.pendingLegacy=settings(data);
 }
 for(const path of Object.keys(data.assignmentVersion?data.assigned||{}:data.sidebarPins||{}))if(path.endsWith('.md')&&(!data.assignmentVersion||data.assigned[path]===true))store.assigned[path]=true;
 if(!data.assignmentVersion&&typeof data.pinnedPath==='string'&&data.pinnedPath.endsWith('.md'))store.assigned[data.pinnedPath]=true;
 if(!data.assignmentVersion)for(const [path,profile]of Object.entries(store.profiles))if(profile.goal!==80000||profile.elements.length||profile.types.some(t=>{const base=DEFAULT_TYPES.find(x=>x.id===t.id);return !base||t.name!==base.name||t.color!==base.color;}))store.assigned[path]=true;
 return store;
}
function profileFor(store,path){
 if(!path||!path.endsWith('.md'))return null;
 if(!Object.hasOwn(store.profiles,path))store.profiles[path]=settings();
 return store.profiles[path];
}
function renameProfiles(store,oldPath,newPath){
 for(const path of Object.keys(store.profiles))if(path===oldPath||path.startsWith(oldPath+'/')){
  const destination=newPath+path.slice(oldPath.length);
  if(!Object.hasOwn(store.profiles,destination)){store.profiles[destination]=store.profiles[path];delete store.profiles[path];}
 }
 for(const path of Object.keys(store.assigned||{}))if(path===oldPath||path.startsWith(oldPath+'/')){store.assigned[newPath+path.slice(oldPath.length)]=true;delete store.assigned[path];}
 if(store.keepOpenPath&&(store.keepOpenPath===oldPath||store.keepOpenPath.startsWith(oldPath+'/')))store.keepOpenPath=newPath+store.keepOpenPath.slice(oldPath.length);
 if(store.pinnedPath===oldPath||store.pinnedPath.startsWith(oldPath+'/'))store.pinnedPath=newPath+store.pinnedPath.slice(oldPath.length);
}
// Preserve offsets/newlines while removing metadata, comments and fenced code.
function structuralSource(text) {
 const lines=text.split('\n'); let front=lines[0]?.trim()==='---', fence=null;
 return lines.map((line,i)=>{
  const blank=()=>line.replace(/[^\r]/g,' ');
  if(front){if(i>0 && /^(---|\.\.\.)\s*$/.test(line))front=false;return blank();}
  const m=line.match(/^ {0,3}(`{3,}|~{3,})(.*)\r?$/);
  if(fence){if(m && m[1][0]===fence[0] && m[1].length>=fence.length && !m[2].trim())fence=null;return blank();}
  if(m){fence=m[1];return blank();} return line;
 }).join('\n');
}
function proseSource(text){return structuralSource(text).replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g,m=>m.replace(/[^\n\r]/g,' '));
}
function countWords(text) {
 const clean=text.replace(/!\[([^\]]*)\]\([^)]*\)/g,' ').replace(/!\[\[[^\]]*\]\]/g,' ')
 .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,(_,target,label)=>label||target)
 .replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/`[^`\n]*`/g,' ')
 .replace(/^ {0,3}#{1,6}\s+.*$/gm,'').replace(/^\s*\[[^\]]+\]:.*$/gm,'');
 return (clean.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[]).length;
}
function analyze(text,chapterLevel=2) {
 if(!Number.isInteger(chapterLevel)||chapterLevel<1||chapterLevel>6)chapterLevel=2;
 const source=proseSource(text), lines=source.split('\n');
 const chapters=[]; let chapterCount=0;let title='Before first chapter',start=0,body=[];
 const push=()=>chapters.push({title,line:start,words:countWords(body.join('\n'))});
 lines.forEach((line,i)=>{const h=line.match(new RegExp('^ {0,3}#{'+chapterLevel+'}\\s+(.+?)\\s*#*\\s*$'));if(h){chapterCount++;push();title=h[1];start=i;body=[];}else body.push(line);});push();
 if(chapters.length>1 && chapters[0].words===0)chapters.shift();
 if(chapters.length===1 && chapters[0].title==='Before first chapter')chapters[0].title='Unchaptered text';
 return {chapterCount,total:chapters.reduce((sum,c)=>sum+c.words,0),chapters};
}
function ranges(text,config) {
 if(!config.highlight)return [];
 const source=proseSource(text), found=[],occupied=new Uint8Array(source.length);
 const entries=config.elements.flatMap(e=>[e.term,...normalizeAliases(e.term,e.aliases)].map(term=>({term,type:e.type}))).sort((a,b)=>b.term.length-a.term.length);
 for(const e of entries){
  const escaped=e.term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const re=new RegExp(escaped,'giu');let m;
  while((m=re.exec(source))){const from=m.index,to=from+m[0].length;
   const before=Array.from(source.slice(Math.max(0,from-2),from)).pop()||'',after=Array.from(source.slice(to,to+2))[0]||'';
   if(/[\p{L}\p{N}_]/u.test(before)||/[\p{L}\p{N}_]/u.test(after))continue;
   let overlap=false;for(let i=from;i<to;i++)if(occupied[i]){overlap=true;break;}if(!overlap){occupied.fill(1,from,to);found.push({from,to,type:e.type});}
  }
 }
 return found.sort((a,b)=>a.from-b.from);
}
function mentionCounts(text,elements){return elements.map(entry=>ranges(text,{highlight:true,elements:[entry]}).length);}
function nextMention(text,entry,offset=0){const matches=ranges(text,{highlight:true,elements:[entry]});return matches.find(match=>match.from>=offset)||matches[0]||null;}
module.exports={registerAvailableIcons,nextMention,mentionCounts,reorderCategory,moveElement,referenceParts,referenceLink,parseAliases,reorderElement,noteLink,imagePath,deleteCategory,structuralSource,normalizeAliases,editElement,storeSettings,profileFor,renameProfiles,ICONS,neutralIcon,DEFAULT_TYPES,progressColor,colorStyle,TYPES,settings,proseSource,countWords,analyze,ranges};
