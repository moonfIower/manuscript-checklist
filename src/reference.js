'use strict';
const {normalizeSectionOrder}=require('./section-order');
const {normalizeProcess}=require('./process');
const {normalizeWritingGoals}=require('./goals');
const {proseSource,normalizeAliases,parseAliases,imagePath,noteLink,settings}=require('./analyzer');
const cleanHeading=value=>value.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,(_,target,label)=>label||target).replace(/[*_`]/g,'').trim();
function headings(text){
 const source=proseSource(text),out=[];let offset=0;
 for(const line of source.split('\n')){const match=/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*\r?$/.exec(line);if(match)out.push({heading:cleanHeading(match[2]),level:match[1].length,from:offset,body:offset+line.length+1});offset+=line.length+1;}
 for(let i=0;i<out.length;i++)out[i].to=out.slice(i+1).find(h=>h.level<=out[i].level)?.from??text.length;
 return out;
}
function sectionEntries(text,section='',levels={}){
 const all=headings(text);let parent=null;
 if(section){const matches=all.filter(h=>(!levels.categoryHeadingLevel||h.level===levels.categoryHeadingLevel)&&h.heading.toLocaleLowerCase()===cleanHeading(section).toLocaleLowerCase());if(matches.length!==1)return {entries:[],error:matches.length?'This section name appears more than once. Give it a unique heading.':'Reference section not found.'};parent=matches[0];}
 const inside=all.filter(h=>(!parent||h.from>=parent.body&&h.from<parent.to));
 const level=levels.elementHeadingLevel||(parent?parent.level+1:inside.length?Math.min(...inside.map(h=>h.level)):2);
 // A dedicated note may have a single H1 title followed by H2 entries.
 if(!parent&&inside.filter(h=>h.level===level).length===1&&level===1&&inside.some(h=>h.level===2))return sectionEntries(text,inside.find(h=>h.level===1).heading);
 return {entries:inside.filter(h=>h.level===level),parent,error:''};
}
function plainDescription(value){return value.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,(_,path,label)=>label||path).replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/\*\*|__|`/g,'').replace(/\\\s*$/gm,'').trim();}
function readFields(body){
 const source=proseSource(body).split(/^ {0,3}#{1,6}\s/m)[0],lines=source.split(/\r?\n/),fields={aliases:'',description:''};let field='';
 for(const line of lines){const match=/^\s*(?:\*\*|__)?(Aliases|Description)\s*:(?:\*\*|__)?\s*(.*)$/i.exec(line);if(match){field=match[1].toLowerCase();fields[field]=match[2].replace(/\\\s*$/,'').trim();continue;}
  if(!line.trim()||/^\s*#/.test(line)||/^\s*!/.test(line)||/^\s*\{photo\}/i.test(line)){field='';continue;}
  if(field==='description')fields.description+='\n'+line;
  else if(field==='aliases'&&/^\s*[-*]\s+/.test(line))fields.aliases+=','+line.replace(/^\s*[-*]\s+/,'');else field='';
 }
 const wiki=/!\[\[([^\]]+)\]\]/g,markdown=/!\[[^\]]*\]\(\s*(?:<([^>\n]+)>|([^\s)\n]+))(?:\s+["'][^"'\n]*["'])?\s*\)/g;let image='',m;
 const images=[];while((m=wiki.exec(source)))images.push({at:m.index,path:imagePath(m[1])});while((m=markdown.exec(source))){let path=m[1]||m[2];try{path=decodeURIComponent(path)}catch{}images.push({at:m.index,path:imagePath(path)});}image=images.sort((a,b)=>a.at-b.at).find(i=>i.path)?.path||'';
 if(!fields.description){const without=source.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g,'').replace(/^.*(?:Aliases|Description)\s*:.*$/gim,'').replace(/^\s*\{photo\}.*$/gim,'');fields.description=without.split(/\r?\n\s*\r?\n/).map(p=>p.trim()).find(p=>p&&!/^#/.test(p))||'';}
 return {aliases:parseAliases(fields.aliases),description:plainDescription(fields.description),image};
}
const PLACEHOLDERS=new Set(['character name','place name','world element']);
function parseReference(text,path,type,section=''){
 const parsed=sectionEntries(text,section);if(parsed.error)return {elements:[],error:parsed.error};
 const names=new Set(),elements=[];
 for(const h of parsed.entries){const body=text.slice(h.body,h.to),fields=readFields(body);
  if(PLACEHOLDERS.has(h.heading.toLocaleLowerCase())&&/\{photo\}/i.test(body)&&/Alternative names/i.test(body))continue;
  const name=h.heading.toLocaleLowerCase();if(names.has(name))return {elements:[],error:`Duplicate element heading: ${h.heading}. Give each entry a unique heading.`};names.add(name);
  elements.push({term:h.heading,aliases:normalizeAliases(h.heading,fields.aliases),description:fields.description,image:fields.image,type,sourceType:type,sourcePath:path,sourceHeading:h.heading,sourceKey:JSON.stringify([path,h.heading]),sourceLine:text.slice(0,h.from).split('\n').length-1,noteLink:path+'#'+h.heading,enabled:true});
 }
 return {elements,error:''};
}
function globalTypes(store,saved){
 if(Array.isArray(saved?.storyTypes))return settings({types:saved.storyTypes}).types;
 const out=[],ids=new Set();
 for(const [,profile] of Object.entries(store.profiles).sort(([a],[b])=>Number(!!store.assigned[b])-Number(!!store.assigned[a])||(saved?.sidebarPins?.[b]||0)-(saved?.sidebarPins?.[a]||0)))for(const type of profile.types){if(!ids.has(type.id)){ids.add(type.id);out.push({...type});}}
 if(!out.length)out.push(...settings().types);
 return out.map(t=>t.id==='vocabulary'&&t.name==='Vocabulary'?{...t,name:'World Building'}:t);
}
function initializeReferences(store,saved={}){
 store.storyTypes=globalTypes(store,saved);store.referenceVersion=1;
 store.referenceTemplate=typeof saved.referenceTemplate==='string'?saved.referenceTemplate:'templates/reference template.md';
 store.templateFolder=typeof saved.templateFolder==='string'?saved.templateFolder:'templates';
 for(const [path,profile]of Object.entries(store.profiles)){
  const old=saved.profiles?.[path]||{};
  profile.references=Object.fromEntries(Object.entries(old.references||{}).filter(([id,b])=>b&&typeof b.path==='string'&&b.path.endsWith('.md')).map(([id,b])=>[id,{path:b.path,section:typeof b.section==='string'?b.section:''}]));
  profile.categoryOrder=Array.isArray(old.categoryOrder)?old.categoryOrder.filter(id=>typeof id==='string'):profile.types.map(t=>t.id);
  profile.cardOrder=Array.isArray(old.cardOrder)?old.cardOrder.filter(key=>typeof key==='string'):[];
  profile.cardTypes=Object.fromEntries(Object.entries(old.cardTypes||{}).filter(([key,id])=>typeof id==='string'));
  profile.previewHeights=Object.fromEntries(Object.entries(old.previewHeights||{}).filter(([key,value])=>Number.isFinite(value)&&value>=64&&value<=1200));
 }
 return store;
}
function ensureReferenceProfile(profile){profile.references??={};profile.categoryOrder??=profile.types.map(t=>t.id);profile.cardOrder??=[];profile.cardTypes??={};profile.previewHeights??={};return profile;}
function categoryKey(name){return name.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase();}
function uniqueCategoryStyles(types){const seen=new Set();return types.filter(type=>{const key=categoryKey(type.name);if(seen.has(key))return false;seen.add(key);return true;});}
function validHeadingLevel(value,fallback){return Number.isInteger(value)&&value>=1&&value<=6?value:fallback;}
function initializeManuscriptReferences(store,saved={}){
 store.scorecardMode=saved.scorecardMode==='process'?'process':'words';
 initializeReferences(store,saved);store.sectionOrder=normalizeSectionOrder(saved.sectionOrder);const reset=saved.referenceVersion!==2;store.defaultWordGoal=Number.isSafeInteger(saved.defaultWordGoal)&&saved.defaultWordGoal>=0?saved.defaultWordGoal:Number.isSafeInteger(saved.wordRange?.[1])&&saved.wordRange[1]>0?saved.wordRange[1]:100000;
 store.chapterGoal=Number.isSafeInteger(saved.chapterGoal)&&saved.chapterGoal>=0?saved.chapterGoal:0;store.chapterWordGoal=Number.isSafeInteger(saved.chapterWordGoal)&&saved.chapterWordGoal>=0?saved.chapterWordGoal:0;store.showDailyWords=saved.showDailyWords!==false;
 store.chapterHeadingLevel=validHeadingLevel(saved.chapterHeadingLevel,2);store.categoryHeadingLevel=Math.min(5,validHeadingLevel(saved.categoryHeadingLevel,1));store.elementHeadingLevel=validHeadingLevel(saved.elementHeadingLevel,Math.min(6,store.categoryHeadingLevel+1));if(store.elementHeadingLevel<=store.categoryHeadingLevel)store.elementHeadingLevel=store.categoryHeadingLevel+1;delete store.wordRange;
 store.writingGoals=normalizeWritingGoals({...saved.writingGoals,words:{daily:100,weekly:500,...saved.writingGoals?.words}});
 store.referenceVersion=2;store.storyTypes=uniqueCategoryStyles(store.storyTypes);delete store.pendingLegacy;
 for(const [path,profile]of Object.entries(store.profiles)){
  const old=saved.profiles?.[path]||{};profile.process=normalizeProcess(old.process);profile.writingGoals=old.writingGoals==null?null:normalizeWritingGoals(old.writingGoals);const paths=[...new Set(Object.values(old.references||{}).map(b=>b?.path).filter(Boolean))];
  profile.referenceNote=typeof old.referenceNote==='string'?old.referenceNote:paths.length===1?paths[0]:'';
  profile.referenceTypes=old.referenceTypes&&typeof old.referenceTypes==='object'?{...old.referenceTypes}:{};
  profile.elements=[];profile.references={};profile.cardTypes={};
  if(reset){profile.categoryOrder=[];profile.cardOrder=[];profile.previewHeights={};}
 }
 return store;
}
function imageEmbeds(body){
 const source=proseSource(body),images=[],wiki=/!\[\[([^\]]+)\]\]/g,markdown=/!\[[^\]]*\]\(\s*(?:<([^>\n]+)>|([^\s)\n]+))(?:\s+["'][^"'\n]*["'])?\s*\)/g;let match;
 while((match=wiki.exec(source)))images.push({at:match.index,to:wiki.lastIndex,path:imagePath(match[1])});
 while((match=markdown.exec(source))){let path=match[1]||match[2];try{path=decodeURIComponent(path)}catch{}images.push({at:match.index,to:markdown.lastIndex,path:imagePath(path)});}
 return images.filter(image=>image.path).sort((a,b)=>a.at-b.at);
}
function firstImage(body){return imageEmbeds(body)[0]?.path||'';}
function trimNoteEdges(value){return value.replace(/^(?:[ \t]*\r?\n)+/,'').replace(/(?:\r?\n[ \t]*)+$/,'');}
function editableNotes(body){const first=imageEmbeds(body)[0],without=first?body.slice(0,first.at)+body.slice(first.to):body,masked=proseSource(without).split(/\r?\n/);return trimNoteEdges(without.split(/\r?\n/).filter((line,index)=>!/^\s*(?:\*\*|__)?Aliases(?:\*\*|__)?\s*:/i.test(masked[index]||'')).join('\n'));}
function manuscriptFields(body){
 const aliases=[],description=[],markdown=[];const masked=proseSource(body).split(/\r?\n/);
 for(const [index,line] of body.split(/\r?\n/).entries()){
  const alias=/^\s*(?:\*\*|__)?Aliases(?:\*\*|__)?\s*:(?:\*\*|__)?\s*(.*)$/i.exec(masked[index]||'');
  if(alias){aliases.push(...parseAliases(alias[1].replace(/\\\s*$/,'')));continue;}
  markdown.push(masked[index]?.trim()?line.replace(/!\[\[([^\]]+)\]\]/g,(embed,target)=>imagePath(target)?'':embed).replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\{photo\}/gi,''):line);
  const stripped=line.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g,'').replace(/\{photo\}/gi,'').replace(/^\s*(?:\*\*|__)?Description(?:\*\*|__)?\s*:(?:\*\*|__)?\s*/i,'');
  description.push(stripped.replace(/^ {0,3}#{1,6}\s+/,''));
 }
 return {image:firstImage(body),aliases:aliases.filter(a=>!['none','n/a','—'].includes(a.trim().toLowerCase())),description:plainDescription(description.join('\n')),descriptionMarkdown:markdown.join('\n').trim()};
}
function parseManuscriptReference(text,path,styles=[],mapping={},levels={}){
 const categoryLevel=levels.categoryHeadingLevel||1,elementLevel=levels.elementHeadingLevel||2;
 const all=headings(text),parents=all.filter(h=>h.level===categoryLevel),seen=new Set(),types=[],elements=[],newTypes=[],nextMapping={...mapping};
 if(!parents.length)return {types:[],elements:[],newTypes:[],mapping:nextMapping,error:`This reference note needs H${categoryLevel} category headings and H${elementLevel} story element headings.`};
 for(const parent of parents){const key=categoryKey(parent.heading);if(seen.has(key))return {types:[],elements:[],newTypes:[],mapping:nextMapping,error:`Duplicate category heading: ${parent.heading}. Give each category heading a unique name.`};seen.add(key);
  let style=styles.find(t=>categoryKey(t.name)===key);
  if(!style){const slug=key.replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||Array.from(key).map(c=>c.codePointAt(0).toString(16)).join('-');let id='reference-'+slug,index=2;while([...styles,...newTypes].some(t=>t.id===id))id='reference-'+slug+'-'+index++;style={id,name:parent.heading,icon:'tag',color:'#9b72cf'};newTypes.push(style);}
  const type={...style,name:parent.heading,sourceSection:parent.heading};types.push(type);nextMapping[key]=style.id;
  const entries=all.filter(h=>h.level===elementLevel&&h.from>parent.from&&h.from<parent.to),names=new Set();
  for(const h of entries){const body=text.slice(h.body,h.to);if(PLACEHOLDERS.has(h.heading.toLocaleLowerCase())&&/\{photo\}/i.test(body)&&/Alternative names/i.test(body))continue;
   const name=h.heading.toLocaleLowerCase();if(names.has(name))return {types:[],elements:[],newTypes:[],mapping:nextMapping,error:`Duplicate element heading in ${parent.heading}: ${h.heading}.`};names.add(name);const fields=manuscriptFields(body);
   elements.push({term:h.heading,...fields,descriptionEditMarkdown:editableNotes(body),sourceSnapshot:text.slice(h.from,h.to),aliases:normalizeAliases(h.heading,fields.aliases),type:style.id,sourceType:style.id,categoryLevel,elementLevel,sourcePath:path,sourceSection:parent.heading,sourceHeading:h.heading,sourceKey:JSON.stringify([path,parent.heading,h.heading]),sourceLine:text.slice(0,h.from).split('\n').length-1,noteLink:path+'#'+h.heading,enabled:true});
  }
 }
 return {types,elements,newTypes,mapping:nextMapping,error:''};
}

function displayKey(entry){return entry.sourceKey||JSON.stringify(['legacy',entry.type,entry.term]);}
function effectiveProfile(store,profile,cache){
 ensureReferenceProfile(profile);
 return new Proxy(profile,{
  get(target,key){
   if(key==='types'){if(target.referenceNote!==undefined){const order=target.categoryOrder;return [...(cache?.get('manuscript')?.types||[])].sort((a,b)=>{const ai=order.indexOf(a.id),bi=order.indexOf(b.id);return (ai<0?Infinity:ai)-(bi<0?Infinity:bi)});}const order=target.categoryOrder;return [...store.storyTypes].sort((a,b)=>{const ai=order.indexOf(a.id),bi=order.indexOf(b.id);return (ai<0?Infinity:ai)-(bi<0?Infinity:bi)});}
   if(key==='elements'){
    if(target.referenceNote!==undefined){const rank=new Map(target.cardOrder.map((key,i)=>[key,i]));return [...(cache?.get('manuscript')?.elements||[])].map(entry=>{entry.descriptionHeight=target.previewHeights[entry.sourceKey]||80;return entry;}).sort((a,b)=>(rank.get(a.sourceKey)??Infinity)-(rank.get(b.sourceKey)??Infinity));}
    const ids=new Set(store.storyTypes.map(t=>t.id)),out=target.elements.filter(e=>!target.references[e.type]&&ids.has(e.type));
    for(const type of store.storyTypes){const loaded=cache?.get(type.id);if(!target.references[type.id]||!loaded)continue;for(const entry of loaded.elements){entry.type=ids.has(target.cardTypes[entry.sourceKey])?target.cardTypes[entry.sourceKey]:type.id;entry.descriptionHeight=target.previewHeights[entry.sourceKey]||80;out.push(entry);}}
    const rank=new Map(target.cardOrder.map((key,i)=>[key,i]));return out.sort((a,b)=>(rank.get(displayKey(a))??Infinity)-(rank.get(displayKey(b))??Infinity));
   }
   return target[key];
  },
  set(target,key,value){if(key==='types'){target.categoryOrder=value.map(t=>t.id);return true;}target[key]=value;return true;}
 });
}
function reorderReferenceCard(profile,entry,before,type=entry.type){
 const elements=profile.elements;if(!elements.includes(entry)||before&&!elements.includes(before)||entry===before)return false;
 if(entry.sourceKey)profile.cardTypes[entry.sourceKey]=type;
 const ordered=elements.filter(e=>e!==entry),index=before?ordered.indexOf(before):ordered.reduce((last,e,i)=>(e.type===type?i+1:last),ordered.length);
 ordered.splice(index,0,entry);entry.type=type;profile.cardOrder=ordered.map(displayKey);profile.categoryCollapsed[type]=false;return true;
}
function renameReferences(store,oldPath,newPath){
 const rename=path=>path===oldPath||path.startsWith(oldPath+'/')?newPath+path.slice(oldPath.length):path;
 store.referenceTemplate=rename(store.referenceTemplate);
 for(const profile of Object.values(store.profiles))for(const key of ['preliminariesNote','referenceNote','outlineNote'])if(profile.process?.[key])profile.process[key]=rename(profile.process[key]);
 for(const profile of Object.values(store.profiles))if(profile.referenceNote)profile.referenceNote=rename(profile.referenceNote);
 for(const profile of Object.values(store.profiles)){
  for(const binding of Object.values(profile.references||{}))binding.path=rename(binding.path);
  const renameKey=key=>{try{const parts=JSON.parse(key);if(Array.isArray(parts)&&parts.length>=2){parts[0]=rename(parts[0]);return JSON.stringify(parts);}}catch{}return key;};
  if(profile.process?.previewHeights)profile.process.previewHeights=Object.fromEntries(Object.entries(profile.process.previewHeights).map(([key,value])=>[renameKey(key),value]));
  profile.cardOrder=(profile.cardOrder||[]).map(renameKey);
  for(const field of ['cardTypes','previewHeights'])profile[field]=Object.fromEntries(Object.entries(profile[field]||{}).map(([key,value])=>[renameKey(key),value]));
 }
}
function matchingSection(type,all){const names=[type.name,...(type.id==='vocabulary'?['World Building','Vocabulary']:[])];return all.find(h=>h.level===1&&names.some(name=>name.toLocaleLowerCase()===h.heading.toLocaleLowerCase()));}
function safeHeading(value){return String(value).replace(/[\r\n]+/g,' ').trim();}
function entryMarkdown(entry,level=2,descriptionLabel=true){
 const aliases=(entry.aliases||[]).map(safeHeading).join(', '),image=imagePath(entry.image),extra=noteLink(entry.noteLink);
 return `${'#'.repeat(level)} ${safeHeading(entry.term)}\n${image?'![[none]]\n'.replace('none',image):''}**Aliases:** ${aliases}\n${descriptionLabel?'**Description:** ':''}${entry.description||''}\n${extra?'\nAdditional reference: [['+extra+']]\n':''}`;
}
function buildReferenceSheet(template,types,elements){
 let text=template.trimEnd()+'\n';
 // Replace each matching category's example entry, preserving the category heading.
 const edits=[];let all=headings(text);
 for(const type of types){const entries=elements.filter(e=>e.type===type.id);if(!entries.length)continue;const section=matchingSection(type,all),body=entries.map(e=>entryMarkdown(e)).join('\n');
  if(section)edits.push({from:section.body,to:section.to,text:'\n'+body+'\n'});else text+='\n# '+safeHeading(type.name)+'\n\n'+body+'\n';
 }
 for(const edit of edits.sort((a,b)=>b.from-a.from))text=text.slice(0,edit.from)+edit.text+text.slice(edit.to);
 all=headings(text);return {text,sections:Object.fromEntries(types.map(t=>[t.id,matchingSection(t,all)?.heading]).filter(([,h])=>h))};
}
function appendReferenceEntry(text,section,name,aliases=[],description='',image='',levels={}){
 const elementLevel=levels.elementHeadingLevel||2;
 if(headings('Notes\n'+description).some(h=>h.level<=elementLevel))throw Error('Use headings deeper than H'+elementLevel+' in the description.');
 const parsed=sectionEntries(text,section,levels);if(parsed.error)throw Error(parsed.error);
 if(parsed.entries.some(h=>h.heading.toLocaleLowerCase()===name.trim().toLocaleLowerCase()))throw Error('That element already exists in this reference section.');
 const level=levels.elementHeadingLevel||(parsed.parent?parsed.parent.level+1:parsed.entries[0]?.level||2);if(level>6)throw Error('Choose a section above heading level 6.');
 const at=parsed.parent?.to??text.length,block='\n\n'+entryMarkdown({term:name,aliases:normalizeAliases(name,aliases),description,image:imagePath(image)},level,false)+'\n';return text.slice(0,at).trimEnd()+block+text.slice(at);
}
function moveManuscriptEntry(text,section,name,destination,before='',levels={}){
 const categoryLevel=levels.categoryHeadingLevel||1,elementLevel=levels.elementHeadingLevel||2;
 const all=headings(text),parent=all.find(h=>h.level===categoryLevel&&h.heading===section),entry=parent&&all.find(h=>h.level===elementLevel&&h.from>parent.from&&h.from<parent.to&&h.heading===name);
 if(!entry)throw Error('That story element heading was changed or removed.');if(section===destination&&name===before)return text;
 const block=text.slice(entry.from,entry.to),remaining=text.slice(0,entry.from)+text.slice(entry.to),next=headings(remaining),target=next.find(h=>h.level===categoryLevel&&h.heading===destination);if(!target)throw Error('Destination category not found in the reference note.');
 const anchor=before?next.find(h=>h.level===elementLevel&&h.from>target.from&&h.from<target.to&&h.heading===before):null;if(before&&!anchor)throw Error('Destination story element changed. Please try again.');const at=anchor?.from??target.to,prefix=remaining.slice(0,at),suffix=remaining.slice(at);
 return prefix+(prefix&&!prefix.endsWith('\n')?'\n':'')+block+(suffix&&!block.endsWith('\n')?'\n':'')+suffix;
}

function updateManuscriptEntry(text,entry,data){
 const categoryLevel=entry.categoryLevel||1,elementLevel=entry.elementLevel||2;
 const all=headings(text),parent=all.find(h=>h.level===categoryLevel&&h.heading===entry.sourceSection),current=parent&&all.find(h=>h.level===elementLevel&&h.from>parent.from&&h.from<parent.to&&h.heading===entry.sourceHeading);
 if(!current)throw Error('This story element was renamed or moved in the reference note. Reopen its editor.');
 if(entry.sourceSnapshot!==undefined&&text.slice(current.from,current.to)!==entry.sourceSnapshot)throw Error('This story element changed in the reference note while you were editing. Reopen its editor to use the latest notes.');
 const target=all.find(h=>h.level===categoryLevel&&h.heading===data.section);if(!target)throw Error('That category no longer exists in the reference note.');
 const name=data.name.trim();if(!name||/[\r\n\[\]#]/.test(name))throw Error('Use a single heading name without # or brackets.');
 if(all.some(h=>h.level===elementLevel&&h.from>target.from&&h.from<target.to&&h!==current&&h.heading.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('That element already exists in this reference category.');
 if(headings('Notes\n'+data.description).some(h=>h.level<=elementLevel))throw Error('Use headings deeper than H'+elementLevel+' in the description.');
 const image=imagePath(data.image),body=text.slice(current.body,current.to),first=imageEmbeds(body)[0],embed=image?(first?.path===image?body.slice(first.at,first.to):'![['+image+']]'):'';
 const aliases=normalizeAliases(name,data.aliases||[]).map(safeHeading).join(', '),newline=text.includes('\r\n')?'\r\n':'\n';
 let block='#'.repeat(elementLevel)+' '+name+'\n'+(embed?embed+'\n':'')+'**Aliases:** '+aliases+'\n\n'+trimNoteEdges(data.description)+'\n\n';block=block.replace(/\r\n?/g,'\n').replace(/\n/g,newline);
 if(data.section===entry.sourceSection)return text.slice(0,current.from)+block+text.slice(current.to);
 const remaining=text.slice(0,current.from)+text.slice(current.to),destination=headings(remaining).find(h=>h.level===categoryLevel&&h.heading===data.section),at=destination.to,prefix=remaining.slice(0,at),suffix=remaining.slice(at);
 return prefix+(prefix&&!prefix.endsWith('\n')?newline:'')+block+suffix;
}

function deleteManuscriptEntry(text,entry){
 const categoryLevel=entry.categoryLevel||1,elementLevel=entry.elementLevel||2;
 const all=headings(text),parent=all.find(h=>h.level===categoryLevel&&h.heading===entry.sourceSection),current=parent&&all.find(h=>h.level===elementLevel&&h.from>parent.from&&h.from<parent.to&&h.heading===entry.sourceHeading);
 if(!current)throw Error('This story element was renamed, moved, or removed in the reference note. Reopen its editor.');
 if(entry.sourceSnapshot!==undefined&&text.slice(current.from,current.to)!==entry.sourceSnapshot)throw Error('This story element changed in the reference note while you were editing. Reopen its editor before deleting it.');
 return text.slice(0,current.from)+text.slice(current.to);
}

function referenceTemplateHeadings(text,levels={}){return text.replace(/^(#{1,2})(?=\s)/gm,heading=>'#'.repeat(heading.length===1?(levels.categoryHeadingLevel||1):(levels.elementHeadingLevel||2)));}
module.exports={referenceTemplateHeadings,categoryKey,uniqueCategoryStyles,deleteManuscriptEntry,updateManuscriptEntry,editableNotes,imageEmbeds,firstImage,moveManuscriptEntry,initializeManuscriptReferences,manuscriptFields,parseManuscriptReference,headings,readFields,parseReference,initializeReferences,ensureReferenceProfile,effectiveProfile,reorderReferenceCard,renameReferences,entryMarkdown,buildReferenceSheet,appendReferenceEntry,matchingSection};
