"use strict";
const {MarkdownRenderer,Component,Plugin,ItemView,MarkdownView,PluginSettingTab,Setting,Modal,SuggestModal,FuzzySuggestModal,Notice,parseYaml,normalizePath,editorInfoField,setIcon,getIconIds}=require('obsidian');
function setPinIcon(el,pinned){setIcon(el,'pin');if(pinned){const svg=el.querySelector?.('svg');if(svg){const slash=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','line');slash.setAttribute('x1','3');slash.setAttribute('y1','3');slash.setAttribute('x2','21');slash.setAttribute('y2','21');svg.append(slash);}}}
const {ViewPlugin,Decoration,WidgetType,EditorView}=require('@codemirror/view');
const {StateEffect,Transaction}=require('@codemirror/state');
const {registerAvailableIcons,nextMention,mentionCounts,reorderCategory,moveElement,referenceParts,referenceLink,structuralSource,parseAliases,reorderElement,noteLink,imagePath,deleteCategory,editElement,storeSettings,profileFor,renameProfiles,settings,analyze,ranges,progressColor,colorStyle,ICONS}=require('./analyzer');
const {normalizeSidebarPins,renameSidebarPins,getChecklistRouter}=require('./sidebar');
const {referenceTemplateHeadings,categoryKey,uniqueCategoryStyles,deleteManuscriptEntry,updateManuscriptEntry,moveManuscriptEntry,headings:referenceHeadings,parseManuscriptReference,initializeManuscriptReferences,parseReference,initializeReferences,ensureReferenceProfile,effectiveProfile,reorderReferenceCard,renameReferences,buildReferenceSheet,appendReferenceEntry}=require('./reference');
const {benchmarkGoal,manuscriptTemplate}=require('./goals');
const {writingGoalSettings,writingGoalsSection}=require('./goals-ui');
const {localDay,writingEvent,writtenWords}=require('./daily');
const {numericWordGoal,noTooltips,rangeSetting,outline,WordCountSync}=require('./support');
const {registerManuscriptBookmarks}=require('./fallback-bookmark');
const {DescriptionEditor}=require('./rich-editor');
const {writingProcess,noteConnection}=require('./process-ui');
const {processScore,processFor,connectPreliminaries,connectProcessNote,preliminariesSections,outlineSections,updatePreliminarySection}=require('./process');
const {arrangeSections}=require('./section-order');
const PLUGIN_ID='manuscript-checklist';
const {legacyBookmark,MARKER,bookmarks,bookmarkChapter,bookmarkEdit}=require('./bookmark');
const VIEW='manuscript-checklist-sidebar', refresh=StateEffect.define();
function storyEditTarget(el,label,open){
 el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label',label);
 el.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();open();},true);
 el.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();open();}},true);
}
function countBadge(parent,count,label){parent.createSpan({text:String(count),cls:'mc-count-badge',attr:{'aria-label':`${count} ${label}`}});}
function highlightSwitch(parent,label,value,onChange){
 const toggle=parent.createEl('button',{attr:{type:'button'},type:'button',cls:'mc-highlight-switch'});
 toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',label);toggle.setAttribute('aria-checked',String(!!value));
 toggle.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();const next=toggle.getAttribute('aria-checked')!=='true';toggle.setAttribute('aria-checked',String(next));onChange(next);});
}
function section(parent,title,key,plugin,count,controls){
 const config=plugin.config;const detail=parent.createEl('details',{cls:'mc-section'});detail.open=!config.collapsed[key];
 detail.sidebarSectionKey=key;const summary=detail.createEl('summary');const arrow=summary.createSpan({cls:'mc-section-chevron',attr:{'aria-hidden':'true'}});setIcon(arrow,'chevron-right');summary.createSpan({text:title});
 if(count!==undefined)countBadge(summary,count,'chapters');
 if(controls)controls(summary);

 detail.addEventListener('toggle',()=>{if(!detail.isConnected)return;const collapsed=!detail.open;if(config.collapsed[key]!==collapsed){config.collapsed[key]=collapsed;plugin.persist();}});
 return detail.createDiv({cls:'mc-section-body'});
}
function categoryName(setting,type){setting.setName('');setting.nameEl.addClass('mc-category-name');const icon=setting.nameEl.createSpan({cls:'mc-category-icon',attr:{'aria-hidden':'true'}});setIcon(icon,type.icon);setting.nameEl.createSpan({text:type.name,cls:'mc-category-label'});}
class IconPicker extends Modal {
 constructor(app,current,onChoose){super(app);this.current=current;this.onChoose=onChoose;}
 onOpen(){const el=this.contentEl;el.createEl('h2',{text:'Choose icon'});const search=el.createEl('input',{type:'search',placeholder:'Search icons, e.g. globe, tree, person…',cls:'mc-icon-search'});search.setAttribute('aria-label','Search icons');const count=el.createDiv({cls:'mc-muted'}),grid=el.createDiv({cls:'mc-icon-grid'}),more=el.createEl('button',{attr:{type:'button'},type:'button',text:'Show more'});let limit=80;
 const draw=()=>{grid.empty();const query=search.value.trim().toLowerCase(),icons=Object.entries(ICONS).filter(([id,label])=>!query||(id+' '+label).toLowerCase().includes(query));count.setText(`${icons.length.toLocaleString()} icons`);for(const [icon,label]of icons.slice(0,limit)){const button=grid.createEl('button',{type:'button',cls:'mc-icon-choice',attr:{type:'button','aria-pressed':String(icon===this.current)}}),glyph=button.createSpan({cls:'mc-picker-glyph',attr:{'aria-hidden':'true'}});setIcon(glyph,icon);button.createSpan({text:label});button.onclick=()=>{this.onChoose(icon);this.close();};}more.hidden=limit>=icons.length;noTooltips(grid);};search.oninput=()=>{limit=80;draw();};more.onclick=()=>{limit+=80;draw();};draw();search.focus();
 }
 onClose(){this.contentEl.empty();}
}
class VaultPicker extends SuggestModal {
 constructor(app,kind,choose){super(app);this.kind=kind;this.choose=choose;this.limit=10000;this.setPlaceholder(kind==='image'?'Search all vault images by name or folder…':'Search all vault notes by name or folder…');}
 getSuggestions(query){const q=query.trim().toLocaleLowerCase(),files=this.kind==='image'?this.app.vault.getFiles().filter(file=>imagePath(file.path)):this.app.vault.getMarkdownFiles();return files.filter(file=>!q||file.path.toLocaleLowerCase().includes(q)||file.name.toLocaleLowerCase().includes(q)).sort((a,b)=>{const rank=file=>file.basename.toLocaleLowerCase()===q?0:file.basename.toLocaleLowerCase().startsWith(q)?1:2;return rank(a)-rank(b)||a.name.localeCompare(b.name)||a.path.localeCompare(b.path);});}
 renderSuggestion(file,el){el.createDiv({text:file.name});el.createDiv({text:file.path,cls:'mc-muted'});}
 onChooseSuggestion(file){this.choose(file);}
}
class ReferenceNotePicker extends FuzzySuggestModal {
 constructor(app,choose){super(app);this.choose=choose;this.setPlaceholder('Find a reference note…');}
 getItems(){return this.app.vault.getMarkdownFiles();}
 getItemText(file){return file.path.replace(/\.md$/i,'');}
 onChooseItem(file){return this.choose(file);}
}
class HeadingPicker extends SuggestModal {
 constructor(app,headings,choose){super(app);this.headings=headings;this.choose=choose;this.limit=10000;this.setPlaceholder('Search headings in this reference note…');}
 getSuggestions(query){return this.headings.filter(h=>h.heading.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));}
 renderSuggestion(heading,el){el.createDiv({text:heading.heading});el.createDiv({text:`Heading ${heading.level}`,cls:'mc-muted'});}
 onChooseSuggestion(heading){this.choose(heading.heading);}
}
function textHeadings(text){const lines=structuralSource(text).replace(/<!--[\s\S]*?-->|%%[\s\S]*?%%/g,m=>m.replace(/[^\n\r]/g,' ')).split('\n'),out=[];lines.forEach((line,index)=>{const atx=/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);if(atx)out.push({heading:atx[2],level:atx[1].length});else if(index&&/^ {0,3}(?:={2,}|-{2,})\s*$/.test(line)&&lines[index-1].trim())out.push({heading:lines[index-1].trim(),level:line.trim()[0]==='='?1:2});});return out;}
function storyThumbnail(parent,app,entry,sourcePath,icon){
 parent.empty();const path=imagePath(entry.image);
 const file=path&&(app.metadataCache.getFirstLinkpathDest(path,sourcePath)||app.vault.getFileByPath(path));
 const fallback=()=>{parent.empty();const glyph=parent.createSpan({cls:'mc-story-placeholder',attr:{'aria-hidden':'true'}});setIcon(glyph,icon);};
 if(file&&imagePath(file.path)){const image=parent.createEl('img',{attr:{src:app.vault.getResourcePath(file),alt:entry.term,loading:'lazy'}});image.addEventListener('error',fallback,{once:true});}else fallback();
}
class AddReferenceEntry extends Modal {
 constructor(app,plugin,file,types,entry=null){super(app);Object.assign(this,{plugin,file,types,entry});}
 onOpen(){const el=this.contentEl;el.createEl('h2',{text:this.entry?'Edit story element':'Add story element'});const form=el.createEl('form',{cls:'mc-edit-form'});
 const nameLabel=form.createEl('label',{text:'Story element name'}),name=nameLabel.createEl('input',{type:'text',placeholder:'story element...'});name.required=true;name.value=this.entry?.term||'';
 const categoryLabel=form.createEl('label',{text:'Category'}),category=categoryLabel.createEl('select');for(const type of this.types)category.createEl('option',{value:type.id,text:type.name});category.value=this.entry?.type||this.types[0]?.id||'';category.required=true;
 form.createEl('div',{text:'Thumbnail',cls:'mc-field-heading'});let image=this.entry?.image||'';const imageRow=form.createDiv({cls:'mc-image-field'}),preview=imageRow.createDiv({cls:'mc-editor-image-preview'}),imageName=imageRow.createSpan({cls:'mc-image-path'});
 const refreshThumbnail=()=>{imageName.setText(image);storyThumbnail(preview,this.app,{term:name.value||'Story element',image},this.plugin.configFor(this.file.path).referenceNote||this.file.path,'image');clearImage.hidden=!image;};
 const chooseImage=imageRow.createEl('button',{attr:{type:'button'},type:'button',text:'Choose image'}),clearImage=imageRow.createEl('button',{attr:{type:'button'},type:'button',text:'Clear image'});chooseImage.onclick=()=>new VaultPicker(this.app,'image',file=>{image=file.path;refreshThumbnail();}).open();clearImage.onclick=()=>{image='';refreshThumbnail();};refreshThumbnail();
 const aliasesLabel=form.createEl('label',{text:'Aliases'}),aliases=aliasesLabel.createEl('textarea',{placeholder:'Alternate names, nicknames, or aliases, separated by commas or new lines…'});aliases.rows=2;aliases.value=(this.entry?.aliases||[]).join(', ');
 form.createEl('div',{text:'Description',cls:'mc-field-heading'});const description=this.descriptionEditor=new DescriptionEditor(form,this.entry?.descriptionEditMarkdown??this.entry?.descriptionMarkdown??'');
 const error=form.createDiv({cls:'mc-edit-error',attr:{role:'alert'}}),actions=form.createDiv({cls:'mc-edit-actions'}),cancel=actions.createEl('button',{attr:{type:'button'},type:'button',text:'Cancel'}),save=actions.createEl('button',{attr:{type:'submit'},type:'submit',text:this.entry?'Save changes':'Add to reference note',cls:'mod-cta'});cancel.onclick=()=>this.close();
 if(this.entry){const remove=actions.createEl('button',{attr:{type:'button'},type:'button',text:'Delete element',cls:'mod-warning mc-delete-element'});remove.onclick=()=>{if(save.disabled)return;new DeleteStoryElementModal(this.app,this.plugin,this.file,this.entry,()=>this.close()).open();};}
 form.onsubmit=async event=>{event.preventDefault();if(save.disabled)return;if(!name.value.trim())return;save.disabled=true;try{if(this.entry)await this.plugin.editReferenceEntry(this.file,this.entry,category.value,name.value.trim(),parseAliases(aliases.value),description.getValue(),image);else await this.plugin.addReferenceEntry(this.file,category.value,name.value.trim(),parseAliases(aliases.value),description.getValue(),image);this.close();}catch(e){error.setText(e.message);save.disabled=false;}};noTooltips(el);name.focus();
 }
 onClose(){this.descriptionEditor?.destroy();this.contentEl.empty();}
}
class DeleteStoryElementModal extends Modal {
 constructor(app,plugin,file,entry,onDeleted){super(app);Object.assign(this,{plugin,file,entry,onDeleted});}
 onOpen(){const el=this.contentEl;el.createEl('h2',{text:`Delete ${this.entry.term}?`});el.createEl('p',{text:'Remove this element’s heading and all its notes from the reference note and sidebar? Image files will stay in the vault.'});const error=el.createDiv({cls:'mc-edit-error',attr:{role:'alert'}}),actions=el.createDiv({cls:'mc-edit-actions'}),cancel=actions.createEl('button',{attr:{type:'button'},type:'button',text:'Cancel'}),remove=actions.createEl('button',{attr:{type:'button'},type:'button',text:'Delete element',cls:'mod-warning'});cancel.onclick=()=>this.close();remove.onclick=async()=>{if(remove.disabled)return;remove.disabled=true;try{await this.plugin.deleteReferenceEntry(this.file,this.entry);this.close();this.onDeleted();}catch(e){error.setText(e.message);remove.disabled=false;}};noTooltips(el);cancel.focus();}
 onClose(){this.contentEl.empty();}
}
function categoryReorder(heading,category,story,id,profile,plugin){
 let suppressClickUntil=0;
 heading.addEventListener('click',event=>{if(event.detail>0&&Date.now()<suppressClickUntil){event.preventDefault();event.stopPropagation();}},true);
 heading.addEventListener('keydown',event=>{if(event.target!==heading||!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const index=profile.types.findIndex(type=>type.id===id);const before=event.key==='ArrowUp'&&index>0?profile.types[index-1].id:event.key==='ArrowDown'&&index<profile.types.length-1?profile.types[index+2]?.id||null:undefined;if(before!==undefined&&reorderCategory(profile,id,before))plugin.changed();});
 heading.addEventListener('mousedown',event=>{
  if(event.button!==0||event.target.closest('button,input,select,a'))return;event.preventDefault();event.stopPropagation();heading.focus({preventScroll:true});
  plugin.cardDragCancel?.();const doc=heading.ownerDocument,win=doc.defaultView,preview=doc.createElement('div');preview.className='mc-card-drop-preview';preview.hidden=true;doc.body.append(preview);
  const start={x:event.clientX,y:event.clientY};let moved=false,destination=undefined;
  const move=event=>{
   if(Math.hypot(event.clientX-start.x,event.clientY-start.y)<5&&!moved)return;moved=true;suppressClickUntil=Date.now()+400;category.classList.add('is-category-dragging');
   const bounds=story.getBoundingClientRect(),panel=story.closest('.mc-panel'),visible=panel.getBoundingClientRect();
   if(event.clientX<bounds.left-12||event.clientX>bounds.right+12||event.clientY<visible.top||event.clientY>visible.bottom){preview.hidden=true;destination=undefined;return;}
   const peers=[...story.children].filter(node=>node.classList.contains('mc-story-category')&&node!==category);
   const next=peers.find(node=>{const rect=node.querySelector('summary').getBoundingClientRect();return event.clientY<rect.top+rect.height/2;});destination=next?.storyType||null;
   const last=peers.at(-1),top=next?next.getBoundingClientRect().top-5:last?last.getBoundingClientRect().bottom+5:bounds.top;
   preview.hidden=false;preview.style.left=`${bounds.left}px`;preview.style.top=`${top}px`;preview.style.width=`${bounds.width}px`;
   if(event.clientY>visible.bottom-48)panel.scrollTop+=18;else if(event.clientY<visible.top+48)panel.scrollTop-=18;
  };
  const finish=event=>{win.removeEventListener('mousemove',move,true);win.removeEventListener('mouseup',finish,true);win.removeEventListener('keydown',cancel,true);preview.remove();category.classList.remove('is-category-dragging');plugin.cardDragCancel=null;if(moved)suppressClickUntil=Date.now()+400;if(event.type==='mouseup'&&moved&&destination!==undefined&&reorderCategory(profile,id,destination))plugin.changed();};
  const cancel=event=>{if(event.key==='Escape')finish(event);};plugin.cardDragCancel=()=>finish({type:'cancel'});
  win.addEventListener('mousemove',move,true);win.addEventListener('mouseup',finish,true);win.addEventListener('keydown',cancel,true);
 });
}
function cardReorder(handle,card,cards,entry,profile,plugin){
 handle.addEventListener('keydown',event=>{if(event.target!==handle||!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const group=profile.elements.filter(item=>item.type===entry.type),index=group.indexOf(entry);if(event.key==='ArrowUp'&&index>0){plugin.reorderStoryElement(profile,entry,group[index-1]);plugin.changed();}else if(event.key==='ArrowDown'&&index<group.length-1){plugin.reorderStoryElement(profile,entry,group[index+2]||null);plugin.changed();}});
 handle.addEventListener('mousedown',event=>{
  if(event.button!==0||event.target.closest('input,textarea,button,a,select,.mc-element-aliases,.mc-description-preview,[contenteditable="true"]'))return;handle.focus({preventScroll:true});event.preventDefault();event.stopPropagation();const doc=card.ownerDocument,win=doc.defaultView;
  const preview=doc.createElement('div');preview.className='mc-card-drop-preview';preview.hidden=true;doc.body.append(preview);
  const start={x:event.clientX,y:event.clientY};let destination=null,destinationType=null,targetCategory=null,moved=false;
  const move=event=>{
   if(Math.hypot(event.clientX-start.x,event.clientY-start.y)<4&&!moved)return;moved=true;card.classList.add('is-reordering');
   targetCategory?.classList.remove('is-drop-target');
   const root=cards.closest('.mc-section-body'),hit=doc.elementFromPoint(event.clientX,event.clientY)?.closest('.mc-story-category');
   if(!hit||!root.contains(hit)){preview.hidden=true;destination=undefined;destinationType=null;targetCategory=null;return;}
   targetCategory=hit;hit.classList.add('is-drop-target');destinationType=hit.storyType;
   const targetCards=hit.querySelector('.mc-story-cards'),bounds=hit.getBoundingClientRect();
   const peers=hit.open?[...targetCards.querySelectorAll('.mc-story-card')].filter(node=>node!==card):[];
   const next=peers.find(node=>{const rect=node.getBoundingClientRect();return event.clientY<rect.top+rect.height/2;});
   destination=next?.storyEntry||null;const last=peers.at(-1),top=next?next.getBoundingClientRect().top-5:last?last.getBoundingClientRect().bottom+5:hit.querySelector('summary').getBoundingClientRect().bottom;
   preview.hidden=false;preview.style.left=`${bounds.left}px`;preview.style.top=`${top}px`;preview.style.width=`${bounds.width}px`;
   const panel=cards.closest('.mc-panel'),rect=panel?.getBoundingClientRect();if(rect){if(event.clientY>rect.bottom-48)panel.scrollTop+=16;else if(event.clientY<rect.top+48)panel.scrollTop-=16;}
  };
  const finish=async event=>{win.removeEventListener('mousemove',move,true);win.removeEventListener('mouseup',finish,true);win.removeEventListener('keydown',cancel,true);preview.remove();targetCategory?.classList.remove('is-drop-target');card.classList.remove('is-reordering');plugin.cardDragCancel=null;if(event.type==='mouseup'&&moved&&destination!==undefined&&destinationType){const error=await plugin.moveStoryElement(profile,entry,destinationType,destination);if(error)new Notice(error);else plugin.changed();}};
  const cancel=event=>{if(event.key==='Escape')finish(event);};plugin.cardDragCancel=()=>finish({type:'cancel'});
  win.addEventListener('mousemove',move,true);win.addEventListener('mouseup',finish,true);win.addEventListener('keydown',cancel,true);
 });
}
function descriptionResize(footer,paragraph,entry,plugin){
 const grip=footer.createEl('button',{type:'button',cls:'mc-description-resize',attr:{type:'button','aria-label':`Resize description for ${entry.term}`}});
 grip.createSpan({cls:'mc-resize-lines',attr:{'aria-hidden':'true'}});
 const height=()=>paragraph.getBoundingClientRect().height;
 const resize=value=>{entry.descriptionHeight=Math.max(64,Math.min(1200,value));paragraph.style.height=`${entry.descriptionHeight}px`;if(entry.sourceKey)plugin.config.previewHeights[entry.sourceKey]=entry.descriptionHeight;};
 grip.addEventListener('keydown',event=>{if(!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();resize(height()+(event.key==='ArrowDown'?16:-16));plugin.persistSoon();});
 grip.addEventListener('mousedown',event=>{
  if(event.button!==0)return;event.preventDefault();event.stopPropagation();plugin.cardDragCancel?.();grip.focus({preventScroll:true});
  const win=grip.ownerDocument.defaultView,startY=event.clientY,startHeight=height();
  const move=event=>{event.preventDefault();resize(startHeight+event.clientY-startY);};
  const finish=event=>{win.removeEventListener('mousemove',move,true);win.removeEventListener('mouseup',finish,true);win.removeEventListener('keydown',cancel,true);win.removeEventListener('blur',finish,true);plugin.cardDragCancel=null;if(event.type==='keydown'||event.type==='cancel')resize(startHeight);plugin.persist();};
  const cancel=event=>{if(event.key==='Escape')finish(event);};plugin.cardDragCancel=()=>finish({type:'cancel'});
  win.addEventListener('mousemove',move,true);win.addEventListener('mouseup',finish,true);win.addEventListener('keydown',cancel,true);win.addEventListener('blur',finish,true);
 });
}
class ManuscriptView extends ItemView {
 constructor(leaf,plugin){super(leaf);this.plugin=plugin;}
 getViewType(){return VIEW;} getDisplayText(){return 'Manuscript Checklist';} getIcon(){return 'book-open';}
 async onOpen(){this.plugin.schedule();}
 async onClose(){if(this.previewComponent){this.removeChild(this.previewComponent);this.previewComponent=null;}}
 render(file,result){
  const el=this.contentEl;if(this.renderedPath===file?.path&&this.plugin.cardDragCancel)return;if(this.renderedPath!==file?.path)this.plugin.cardDragCancel?.();this.renderedPath=file?.path;const scroll=el.scrollTop;if(this.previewComponent)this.removeChild(this.previewComponent);this.previewComponent=this.addChild(new Component());el.empty();el.addClass('mc-panel');
  el.createEl('h2',{text:'Manuscript Checklist'});
  if(!file){el.createEl('p',{text:'Open a Markdown note to begin.'});return;}
  if(!this.plugin.isAssigned(file.path)){el.createDiv({text:file.path,cls:'mc-profile-path'});el.createEl('p',{text:'Pin sidebar to apply Manuscript Checklist to this note.'});const pin=el.createEl('button',{attr:{type:'button'},text:'Pin sidebar'});pin.onclick=()=>this.plugin.setSidebarPin(file.path,true);noTooltips(el);return;}
  const c=this.plugin.configFor(file.path),target=numericWordGoal(result.meta?.word_goal,this.plugin.store.defaultWordGoal),pct=target?result.total/target*100:0,chapterGoal=benchmarkGoal(result.meta?.chapter_goal,this.plugin.store.chapterGoal),chapterWordGoal=benchmarkGoal(result.meta?.chapter_word_goal,this.plugin.store.chapterWordGoal);
  el.createDiv({text:file.path,cls:'mc-profile-path'});
  if(this.plugin.store.pendingLegacy){const adopt=el.createEl('button',{attr:{type:'button'},text:'Import previous library and goal into this manuscript'});adopt.onclick=()=>{this.plugin.store.profiles[file.path]=this.plugin.store.pendingLegacy;delete this.plugin.store.pendingLegacy;this.plugin.changed();};}
  const processMode=this.plugin.store.scorecardMode==='process',score=processMode?processScore(processFor(c),{total:result.total,wordGoal:target,chapterCount:result.chapterCount,chapterGoal}):null,scorePct=processMode?score.percent:pct,scoreMax=processMode?100:target,scoreNow=processMode?score.percent:result.total;
  const card=el.createDiv({cls:'mc-progress'}),ring=scoreMax?card.createDiv({cls:'mc-ring'}):null;
  if(ring){
  ring.style.setProperty('--mc-color',progressColor(scorePct));
  ring.style.setProperty('--mc-progress',`${Math.min(100,scorePct)}%`);
  ring.setAttribute('role','progressbar');ring.setAttribute('aria-label',processMode?'Writing process completion':'Manuscript word goal');
  ring.setAttribute('aria-valuemin','0');ring.setAttribute('aria-valuemax',String(scoreMax));ring.setAttribute('aria-valuenow',String(Math.min(scoreMax,scoreNow)));
  ring.createSpan({text:`${Math.floor(scorePct+1e-9)}%`});}
  const description=card.createDiv({cls:'mc-progress-description'});
  description.createEl('strong',{text:processMode?`${score.completed} / ${score.total} phases complete`:`${result.total.toLocaleString()} words`});
  if(processMode)description.createDiv({cls:'mc-progress-goal',text:`${score.stepsComplete} steps complete · ${score.stepsRemaining} steps remaining`});
  else if(target)description.createDiv({cls:'mc-progress-goal',text:`${target.toLocaleString()} goal · ${Math.max(0,target-result.total).toLocaleString()} remaining`});
  if(this.plugin.store.showDailyWords){const todayWords=c.dailyWords[localDay()]||0;description.createDiv({cls:'mc-daily-words',text:`${todayWords.toLocaleString()} ${todayWords===1?'word':'words'} written today`});}
  writingGoalsSection(el,this.plugin.store,c,()=>this.plugin.openSettings(),{total:result.total,wordGoal:target,chapterCount:result.chapterCount,chapterGoal,meta:result.meta});
  const actions=el.createDiv({cls:'mc-sidebar-actions'}),pin=actions.createEl('button',{cls:'mc-pin',type:'button',attr:{type:'button','aria-pressed':String(this.plugin.isSidebarPinned(file.path))}});
  const pinIcon=pin.createSpan({cls:'mc-pin-icon',attr:{'aria-hidden':'true'}});setPinIcon(pinIcon,this.plugin.isSidebarPinned(file.path));pin.createSpan({text:this.plugin.isSidebarPinned(file.path)?'Unpin sidebar':'Pin sidebar'});
  pin.onclick=()=>this.plugin.setSidebarPin(file.path,!this.plugin.isSidebarPinned(file.path));
  const hold=actions.createEl('button',{type:'button',cls:'mc-keep-open-button',attr:{type:'button','aria-pressed':String(this.plugin.store.keepOpenPath===file.path)}});const holdIcon=hold.createSpan({cls:'mc-pin-icon',attr:{'aria-hidden':'true'}});setIcon(holdIcon,'panel-right-open');hold.createSpan({text:'Keep open in other notes'});hold.onclick=()=>this.plugin.setKeepOpen(file.path,this.plugin.store.keepOpenPath!==file.path);
  const chapters=section(el,'Chapters','chapters',this.plugin,result.chapterCount);
  const bookmark=this.plugin.bookmarkProvider()?result.bookmarks[0]:null,owner=bookmark?bookmarkChapter(result.chapters,bookmark.line):-1;
  const showBookmark=()=>{const button=chapters.createEl('button',{attr:{type:'button'},type:'button',cls:'mc-bookmark-link'});const icon=button.createSpan({cls:'mc-bookmark-icon',attr:{'aria-hidden':'true'}});setIcon(icon,'bookmark');button.createSpan({text:'Bookmark'});button.createSpan({cls:'mc-bookmark-divider',attr:{'aria-hidden':'true'}});button.onclick=()=>this.plugin.jumpToBookmark(file);};
  if(bookmark&&owner===-1)showBookmark();
  for(const [index,chapter] of result.chapters.entries()){const row=chapters.createDiv({cls:'mc-chapter'});const b=row.createEl('button',{attr:{type:'button'},text:chapter.title});b.onclick=async()=>{const leaf=this.app.workspace.getLeaf(false);await leaf.openFile(file);if(leaf.view instanceof MarkdownView){leaf.view.editor.setCursor({line:chapter.line,ch:0});leaf.view.editor.scrollIntoView({from:{line:chapter.line,ch:0},to:{line:chapter.line,ch:0}},true);}};const count=row.createSpan({cls:'mc-chapter-word-count',text:chapter.words.toLocaleString()});if(chapterWordGoal&&result.chapterCount&&(index>0||result.chapters.length===result.chapterCount)){count.style.color=progressColor(chapter.words/chapterWordGoal*100);count.setAttribute('aria-label',`${chapter.words.toLocaleString()} words of ${chapterWordGoal.toLocaleString()} goal`);}if(bookmark&&owner===index)showBookmark();}
  if(this.plugin.bookmarkProvider()){const place=chapters.createEl('button',{attr:{type:'button'},type:'button',cls:'mc-bookmark-place'});const icon=place.createSpan({cls:'mc-bookmark-icon',attr:{'aria-hidden':'true'}});setIcon(icon,'bookmark');place.createSpan({text:bookmark?'Move bookmark':'Add bookmark'});place.onclick=()=>this.plugin.placeBookmarkFor(file);}
  const story=section(el,'Story elements','story',this.plugin);
  const referenceRow=story.createDiv({cls:'mc-manuscript-reference mc-story-actions'}),referenceControls=referenceRow.createDiv({cls:'mc-story-reference-controls'});
  if(c.referenceNote){
   const openReference=referenceControls.createEl('button',{attr:{type:'button'},type:'button',cls:'mc-story-reference mc-reference-note-name'}),icon=openReference.createSpan({cls:'mc-category-icon',attr:{'aria-hidden':'true'}});setIcon(icon,'file');openReference.createSpan({cls:'mc-reference-file-label',text:c.referenceNote.replace(/^.*\//,'').replace(/\.md$/i,'')});openReference.onclick=()=>this.plugin.openReference(c.referenceNote);
   openReference.setAttribute('aria-pressed','true');openReference.setAttribute('aria-description','Right-click to change the linked note.');openReference.oncontextmenu=event=>{event.preventDefault();this.plugin.chooseManuscriptReference(file);};
  }else{const connectReference=referenceControls.createEl('button',{attr:{type:'button'},type:'button',text:'Connect reference note'});connectReference.onclick=()=>this.plugin.chooseManuscriptReference(file);}
  const highlight=referenceRow.createEl('button',{type:'button',cls:'mc-story-highlight-button',attr:{type:'button','aria-label':'Highlight story elements in editor','aria-pressed':String(c.highlight)}}),highlightIcon=highlight.createSpan({cls:'mc-pin-icon',attr:{'aria-hidden':'true'}});setIcon(highlightIcon,'highlighter');highlight.createSpan({text:'Highlight'});highlight.onclick=()=>{c.highlight=!c.highlight;this.plugin.changed();};
  const sourceError=result.sourceErrors?.manuscript;if(sourceError)story.createEl('p',{cls:'mc-reference-error',text:sourceError});
  if(!c.referenceNote)story.createEl('p',{cls:'mc-muted',text:`Connect this manuscript’s reference note to generate categories from H${this.plugin.store.categoryHeadingLevel} headings and cards from H${this.plugin.store.elementHeadingLevel} headings.`});
  for(const definition of c.types){
   const type=definition.id,entries=c.elements.filter(entry=>entry.type===type);
   const category=story.createEl('details',{cls:'mc-story-category'});category.open=!c.categoryCollapsed[type];category.storyType=type;
   const heading=category.createEl('summary');categoryReorder(heading,category,story,type,c,this.plugin);const arrow=heading.createSpan({cls:'mc-section-chevron',attr:{'aria-hidden':'true'}});setIcon(arrow,'chevron-right');
   const icon=heading.createSpan({cls:'mc-category-icon',attr:{'aria-hidden':'true'}});setIcon(icon,definition.icon);heading.createSpan({text:definition.name});countBadge(heading,entries.length,definition.name);
   category.addEventListener('toggle',()=>{if(!category.isConnected)return;const collapsed=!category.open;if(c.categoryCollapsed[type]!==collapsed){c.categoryCollapsed[type]=collapsed;this.plugin.persist();}});
   const cards=category.createDiv({cls:'mc-story-cards'});
   if(!entries.length)cards.createDiv({text:'No elements yet.',cls:'mc-story-empty'});
   for(const entry of entries){
    const card=cards.createDiv({cls:'mc-story-card'}),head=card.createDiv({cls:'mc-story-card-head'});card.storyEntry=entry;
    card.tabIndex=0;card.setAttribute('aria-label',`${entry.term} card. Drag the card background to reorder, or use Alt and arrow keys.`);cardReorder(card,card,cards,entry,c,this.plugin);
    if(imagePath(entry.image)){
    const thumb=head.createEl('button',{type:'button',cls:'mc-story-thumb',attr:{type:'button','aria-label':`Edit thumbnail for ${entry.term}`}});storyThumbnail(thumb,this.app,entry,entry.sourcePath||file.path,definition.icon);thumb.onclick=()=>this.plugin.editStoryElement(file,entry);
    }
    const identity=head.createDiv({cls:'mc-story-identity'}),nameRow=identity.createDiv({cls:'mc-story-name-row'}),edit=nameRow.createEl('button',{type:'button',cls:'mc-story-name',text:entry.term,attr:{type:'button','aria-label':`Edit ${entry.term}`}});edit.onclick=()=>this.plugin.editStoryElement(file,entry);
    if(entry.aliases?.length){const aliases=identity.createDiv({text:entry.aliases.join(' · '),cls:'mc-element-aliases'});storyEditTarget(aliases,`Edit aliases for ${entry.term}`,()=>this.plugin.editStoryElement(file,entry));}
    const mentions=result.mentions[c.elements.indexOf(entry)]||0;const mentionButton=nameRow.createEl('button',{type:'button',cls:'mc-story-mentions',text:mentions.toLocaleString(),attr:{type:'button','aria-label':`${mentions.toLocaleString()} ${mentions===1?'mention':'mentions'} of ${entry.term}. Jump to next mention`}});mentionButton.disabled=mentions===0;mentionButton.onclick=()=>this.plugin.jumpToMention(file,entry).catch(error=>{console.error(error);new Notice('Could not open this mention. Please try again.');});
    const paragraph=card.createDiv({cls:'mc-card-description mc-description-preview markdown-rendered'});
    const markdown=entry.descriptionMarkdown??entry.description??'';if(markdown.trim()){MarkdownRenderer.render(this.app,markdown,paragraph,entry.sourcePath||file.path,this.previewComponent).then(()=>{for(const checkbox of paragraph.querySelectorAll('input[type=checkbox]'))checkbox.disabled=true;}).catch(error=>{console.error(error);if(paragraph.isConnected)paragraph.setText(entry.description||markdown);});}else paragraph.setText('No description yet.');paragraph.style.height=`${entry.descriptionHeight||80}px`;paragraph.tabIndex=0;paragraph.setAttribute('aria-label',`${entry.term} description preview`);storyEditTarget(paragraph,`Edit description for ${entry.term}`,()=>this.plugin.editStoryElement(file,entry));
    const footer=card.createDiv({cls:'mc-story-card-footer'});
    descriptionResize(footer,paragraph,entry,this.plugin);
   }
  }
  if(c.referenceNote&&c.types.length){const add=story.createEl('button',{attr:{type:'button'},type:'button',text:'Add to reference note'});add.onclick=()=>new AddReferenceEntry(this.app,this.plugin,file,c.types).open();}
  for(const [id,title,key,preview]of [['preliminaries','Preliminaries','preliminaries',result.preliminaries],['itinerary','Outline','outline',result.outline]]){const body=section(el,title,key,this.plugin);body.addClass('mc-note-section');noteConnection(body,this.plugin,file,processFor(c),id,preview,this.previewComponent,choose=>new VaultPicker(this.app,'note',choose).open());}
  writingProcess(el,this.plugin,file,result.preliminaries,this.previewComponent,choose=>new VaultPicker(this.app,'note',choose).open(),{outline:result.outline,total:result.total,wordGoal:target,chapterGoal,chapterWordGoal,chapterCount:result.chapterCount,chapters:result.chapters.filter((chapter,index)=>result.chapterCount&&(index>0||result.chapters.length===result.chapterCount))});
  arrangeSections(el,this.plugin);const editSettings=el.createEl('button',{attr:{type:'button'},type:'button',text:'Edit settings',cls:'mc-edit-settings'});const settingsIcon=editSettings.createSpan({cls:'mc-button-edit-icon',attr:{'aria-hidden':'true'}});setIcon(settingsIcon,'pencil');editSettings.insertBefore(settingsIcon,editSettings.firstChild);editSettings.onclick=()=>this.plugin.openSettings();
  noTooltips(el);el.scrollTop=scroll;
 }
}
class CategoryPicker extends SuggestModal {
 constructor(app,types,choose){super(app);this.types=types;this.choose=choose;this.setPlaceholder('Choose a story element category…');}
 getSuggestions(query){return this.types.filter(t=>t.name.toLowerCase().includes(query.trim().toLowerCase()));}
 renderSuggestion(type,el){const icon=el.createSpan({cls:'mc-category-icon',attr:{'aria-hidden':'true'}});setIcon(icon,type.icon);el.createSpan({text:type.name});}
 onChooseSuggestion(type){this.choose(type);}
}
class ManuscriptSettings extends PluginSettingTab {
 constructor(app,plugin){super(app,plugin);this.plugin=plugin;}
 async display(){const ticket=(this.displayTicket||0)+1;this.displayTicket=ticket;const types=await this.plugin.categorySettingsTypes();if(ticket!==this.displayTicket)return;const el=this.containerEl;el.empty();el.addClass('mc-settings');
 el.createEl('h3',{text:'Scorecard'});
 new Setting(el).setName('Scorecard progress').setDesc('Choose what the top scorecard tracks. Writing process weights: Brainstorming 15%, Writing 35%, Editing 30%, Design 10%, Publishing 10%. Writing benchmarks contribute as they progress; checklist steps contribute when checked.').addDropdown(d=>d.addOption('words','Manuscript word count').addOption('process','Writing process').setValue(this.plugin.store.scorecardMode).onChange(value=>{this.plugin.store.scorecardMode=value;this.plugin.changed();}));
 el.createEl('h3',{text:'Writing benchmarks'});
 const numberSetting=(label,key,description,allowZero=false)=>new Setting(el).setName(label).setDesc(description).addText(t=>{t.inputEl.type='number';t.inputEl.min=allowZero?'0':'1';t.inputEl.step='1';t.setValue(String(this.plugin.store[key])).onChange(value=>{const n=Number(value);if(!value.trim()||!Number.isSafeInteger(n)||n<(allowZero?0:1)){t.inputEl.setAttribute('aria-invalid','true');return;}t.inputEl.removeAttribute('aria-invalid');this.plugin.store[key]=n;this.plugin.changed();});});
 numberSetting('Manuscript word count','defaultWordGoal','Default word goal for newly assigned notes. Override with an individual note’s word_goal property. Set to 0 to turn off.',true);
 numberSetting('Chapter count goal','chapterGoal','Optional target number of chapters. Override with an individual note’s chapter_goal property. Set to 0 to turn off.',true);
 numberSetting('Words per chapter goal','chapterWordGoal','Color chapter word counts against this target. Override with an individual note’s chapter_word_goal property. Set to 0 to turn off.',true);
 el.createEl('h3',{text:'Writing goals'});
 new Setting(el).setName('Words written today').setDesc('Show newly typed and pasted words today. Deleting words does not subtract from this total.').addToggle(t=>t.setValue(this.plugin.store.showDailyWords).onChange(value=>{this.plugin.store.showDailyWords=value;this.plugin.changed();}));
 writingGoalSettings(el,this.plugin.store.writingGoals,goals=>{this.plugin.store.writingGoals=goals;this.plugin.changed();});
 el.createEl('h3',{text:'Heading levels'});
 const levelSetting=(label,key,min,max)=>new Setting(el).setName(label).addDropdown(d=>{for(let level=min;level<=max;level++)d.addOption(String(level),'H'+level);d.setValue(String(this.plugin.store[key])).onChange(value=>{this.plugin.store[key]=Number(value);if(this.plugin.store.elementHeadingLevel<=this.plugin.store.categoryHeadingLevel)this.plugin.store.elementHeadingLevel=this.plugin.store.categoryHeadingLevel+1;this.plugin.referenceCache.clear();this.plugin.changed();this.display();});});
 levelSetting('Chapter headings','chapterHeadingLevel',1,6);
 levelSetting('Story element categories','categoryHeadingLevel',1,5);
 levelSetting('Individual story elements','elementHeadingLevel',this.plugin.store.categoryHeadingLevel+1,6);
 el.createEl('h3',{text:'Story elements'});el.createEl('p',{text:`Categories come from H${this.plugin.store.categoryHeadingLevel} headings in connected reference notes. Matching names share one icon and color across manuscripts. Add, rename, or remove categories in the reference notes.`});
 if(!types.length)el.createEl('p',{cls:'mc-muted',text:'Connect a reference note from a manuscript sidebar to choose category icons and colors.'});
 for(const type of types){const row=new Setting(el);row.settingEl.addClass('mc-category-setting');categoryName(row,type);const icon=row.controlEl.createEl('button',{attr:{type:'button'},type:'button',text:'Icon'});icon.onclick=()=>new IconPicker(this.app,type.icon,value=>{type.icon=value;this.plugin.changed();this.display();}).open();
 const color=row.controlEl.createEl('input',{type:'color'});color.value=type.color;color.setAttribute('aria-label',`${type.name} highlight color`);color.oninput=()=>{type.color=color.value;this.plugin.changed();};
 }
 el.createEl('h3',{text:'Writing templates'});
 new Setting(el).setName('Template folder').addText(t=>t.setValue(this.plugin.store.templateFolder).onChange(value=>{this.plugin.store.templateFolder=value.trim();this.plugin.persist();}));
 new Setting(el).setName('Create preliminaries template').setDesc('Add this plugin’s recommended preliminaries template to your template folder.').addButton(b=>b.setButtonText('Create preliminaries template').onClick(()=>this.plugin.createPreliminariesTemplate().catch(e=>new Notice(e.message))));
 new Setting(el).setName('Create reference template').setDesc('Add this plugin’s recommended reference template to your template folder.').addButton(b=>b.setButtonText('Create reference template').onClick(()=>this.plugin.createReferenceTemplate().catch(e=>new Notice(e.message))));
 new Setting(el).setName('Create outline template').setDesc('Add this plugin’s recommended outline template to your template folder.').addButton(b=>b.setButtonText('Create outline template').onClick(()=>this.plugin.createOutlineTemplate().catch(e=>new Notice(e.message))));
 new Setting(el).setName('Create manuscript template').setDesc('Add this plugin’s recommended manuscript template to your template folder. Edit the writing goal properties found in this manuscript template in an individual manuscript’s note to override the default writing goals and use different writing goals per manuscript.').addButton(b=>b.setButtonText('Create manuscript template').onClick(()=>this.plugin.createManuscriptTemplate().catch(e=>new Notice(e.message))));noTooltips(el);
 }
}
module.exports=class ManuscriptPlugin extends Plugin {
 async onload(){
  registerAvailableIcons(typeof getIconIds==='function'?getIconIds():[]);const saved=await this.loadData();this.store=initializeManuscriptReferences(storeSettings(saved),saved||{});this.referenceCache=new Map();this.store.sidebarPins=normalizeSidebarPins(saved?.sidebarPins,saved?.sidebarPinVersion?'':saved?.pinnedPath);this.store.sidebarPinVersion=1;this.store.pinnedPath='';this.emptyConfig=settings();this.revision=0;this.renderTicket=0;this.saveChain=Promise.resolve();
  this.router=getChecklistRouter(this.app,MarkdownView);this.router.register({id:PLUGIN_ID,viewType:VIEW,getPins:()=>this.store.sidebarPins,getHeldPath:()=>this.heldFile()?.path,persist:()=>this.persist(),changed:()=>{this.revision++;this.refreshEditors();this.schedule();}});this.register(()=>this.router.unregister(PLUGIN_ID));
  this.wordCounts=new WordCountSync(this.app,{parseYaml,defaultGoal:()=>this.store.defaultWordGoal,eligible:file=>{if(!this.isAssigned(file.path))return false;const owner=this.router.owner(file.path),fm=this.app.metadataCache?.getFileCache?.(file)?.frontmatter;return owner?owner.id===PLUGIN_ID:!(fm?.copywriter===true&&['article','webpage'].includes(fm.content_type));},openText:file=>{let text;this.app.workspace.iterateAllLeaves?.(leaf=>{if(leaf.view instanceof MarkdownView&&leaf.view.file?.path===file.path)text=leaf.view.editor.getValue();});return text;},count:text=>analyze(text,this.store.chapterHeadingLevel).total});this.register(()=>this.wordCounts.stop());
  this.registerView(VIEW,leaf=>new ManuscriptView(leaf,this));this.settingsTab=new ManuscriptSettings(this.app,this);this.addSettingTab(this.settingsTab);
  this.addRibbonIcon('book-open','Open Manuscript Checklist',()=>this.open());
  this.addCommand({id:'unassign-manuscript',name:'Unassign manuscript',callback:async()=>{const file=this.target();if(!file||!this.isAssigned(file.path))return;if(this.store.keepOpenPath===file.path)this.store.keepOpenPath='';await this.setSidebarPin(file.path,false);delete this.store.assigned[file.path];this.changed();}});
  this.addCommand({id:'open-sidebar',name:'Open sidebar',callback:()=>this.open()});
  this.addCommand({id:'pin-manuscript',name:'Pin active note as manuscript',editorCallback:(_,view)=>{this.setSidebarPin(view.file.path,true);}});
  this.addCommand({id:'follow-active-note',name:'Unpin sidebar for active note',callback:()=>this.setSidebarPin(this.target()?.path,false)});
  this.addCommand({id:'place-bookmark',name:'Place bookmark at cursor',editorCallback:(editor,view)=>this.placeBookmark(editor,view.file)});
  this.addCommand({id:'convert-bookmark-heading',name:'Convert existing BOOKMARK heading to marker',editorCallback:(editor,view)=>{const provider=this.bookmarkProvider();if(provider)provider.convert(editor,view.file);else new Notice('Enable Note Bookmark to use bookmarks.');}});
  this.addCommand({id:'jump-to-bookmark',name:'Jump to bookmark',callback:()=>{const file=this.target();if(file)this.jumpToBookmark(file);}});
  registerManuscriptBookmarks(this);
  const plugin=this;this.today=localDay();this.countedTransactions=new WeakSet();
  this.registerInterval(setInterval(()=>{const day=localDay();if(day!==this.today){this.today=day;this.schedule();}},30000));
  this.registerEditorExtension(ViewPlugin.fromClass(class {
   update(update){
    if(!update.docChanged)return;
    for(const transaction of update.transactions){
     if(plugin.countedTransactions.has(transaction)||!transaction.docChanged)continue;
     plugin.countedTransactions.add(transaction);
     const event=transaction.annotation(Transaction.userEvent);if(!writingEvent(event))continue;
     const file=transaction.state.field(editorInfoField,false)?.file;if(!file||file.extension!=='md'||!plugin.isAssigned(file.path))continue;
     const insertions=[];transaction.changes.iterChanges((_a,_b,from,to)=>{if(to>from)insertions.push({from,to});});
     const count=writtenWords(transaction.state.doc.toString(),insertions);if(!count)continue;
     const profile=profileFor(plugin.store,file.path),day=localDay();profile.dailyWords[day]=(profile.dailyWords[day]||0)+count;
     if(!plugin.dailySaveTimer)plugin.dailySaveTimer=setTimeout(()=>{plugin.dailySaveTimer=null;plugin.persist();},1000);
     plugin.schedule();
    }
   }
  }));
  this.registerEditorExtension(ViewPlugin.fromClass(class {
   constructor(view){this.revision=plugin.revision;this.decorations=this.build(view);}
   build(view){const file=view.state.field(editorInfoField,false)?.file;
    if(!file || !plugin.isAssigned(file.path)||file.path!==plugin.target()?.path)return Decoration.none;
    return Decoration.set(ranges(view.state.doc.toString(),plugin.config).map(r=>Decoration.mark({class:'mc-story-highlight',attributes:{style:colorStyle(plugin.config.types.find(t=>t.id===r.type).color)}}).range(r.from,r.to)),true);
   }
   update(update){if(update.docChanged||this.revision!==plugin.revision||update.transactions.some(t=>t.effects.some(e=>e.is(refresh)))){this.revision=plugin.revision;this.decorations=this.build(update.view);}}
  },{decorations:value=>value.decorations}));
  for(const event of ['active-leaf-change','file-open'])this.registerEvent(this.app.workspace.on(event,()=>{this.revision++;this.schedule();this.refreshEditors();}));
  this.registerEvent(this.app.workspace.on('note-bookmark:changed',()=>{this.revision++;this.refreshEditors();this.schedule();}));
  this.registerEvent(this.app.workspace.on('editor-change',()=>this.schedule()));
  this.registerEvent(this.app.vault.on('modify',file=>{this.wordCounts.request(file);this.schedule();}));
  this.registerEvent(this.app.vault.on('delete',file=>{if(this.store.keepOpenPath===file.path||this.store.keepOpenPath.startsWith(file.path+'/'))this.store.keepOpenPath='';for(const path of Object.keys(this.store.assigned))if(path===file.path||path.startsWith(file.path+'/'))delete this.store.assigned[path];for(const path of Object.keys(this.store.sidebarPins))if(path===file.path||path.startsWith(file.path+'/'))delete this.store.sidebarPins[path];this.persist();this.router.routeActive(true).catch(console.error);this.schedule();this.refreshEditors();}));
  this.registerEvent(this.app.vault.on('rename',(file,old)=>{renameProfiles(this.store,old,file.path);renameReferences(this.store,old,file.path);this.referenceCache.clear();this.store.sidebarPins=renameSidebarPins(this.store.sidebarPins,old,file.path);this.router.routeActive(true).catch(console.error);if(this.lastFile?.path===old)this.lastFile=file;this.changed();}));
  this.app.workspace.onLayoutReady(()=>{if(this.unloaded)return;this.scheduleMidnight();for(const path of Object.keys(this.store.assigned)){const file=this.app.vault.getAbstractFileByPath?.(path);if(file)this.wordCounts.request(file);}this.schedule();this.router.routeActive(true).catch(console.error);});
 }
 isSidebarPinned(path){return !!path&&Object.hasOwn(this.store.sidebarPins||{},path);}
 isAssigned(path){return !!path&&this.store.assigned?.[path]===true;}
 choosePhaseIcon(current,choose){new IconPicker(this.app,current,choose).open();}
 openSettings(){const path=this.target()?.path;if(this.isAssigned(path)&&this.settingsTab)this.settingsTab.selectedPath=path;this.app.setting?.open();this.app.setting?.openTabById(PLUGIN_ID);}
 async setSidebarPin(path,enabled){if(enabled){this.store.assigned[path]=true;profileFor(this.store,path);}await this.router.remember(PLUGIN_ID,path,enabled);}
 heldFile(){const path=this.store.keepOpenPath;return path&&this.isAssigned(path)?this.app.vault.getAbstractFileByPath?.(path)||null:null;}
 async setKeepOpen(path,enabled){this.store.keepOpenPath=enabled?path:'';await this.persist();await this.router.routeActive(true);this.refreshEditors();this.schedule();}
 target(){return this.heldFile()||this.app.workspace.getActiveViewOfType(MarkdownView)?.file||this.app.workspace.getActiveFile?.()||this.lastFile||null;}
 configFor(path){const raw=profileFor(this.store,path);if(raw.referenceNote===undefined){raw.referenceNote='';raw.elements=[];raw.referenceTypes={};raw.categoryOrder=[];}return effectiveProfile(this.store,raw,this.referenceCache.get(path));}
 get config(){const path=this.target()?.path;return this.isAssigned(path)?this.configFor(path):this.emptyConfig;}
 scheduleMidnight(){clearTimeout(this.midnightTimer);const now=new Date(),next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);this.midnightTimer=setTimeout(()=>{this.today=localDay();this.schedule();this.scheduleMidnight();},Math.max(1,next.getTime()-now.getTime()+25));}
 schedule(){if(this.unloaded)return;clearTimeout(this.timer);this.timer=setTimeout(()=>this.render().catch(console.error),180);}
 async render(){if(this.unloaded)return;const ticket=++this.renderTicket,file=this.target();if(file?.extension!=='md'){for(const leaf of this.app.workspace.getLeavesOfType(VIEW))leaf.view.render(null,null);return;}this.lastFile=file;if(!this.isAssigned(file.path)){for(const leaf of this.app.workspace.getLeavesOfType(VIEW))leaf.view.render(file,null);return;}
  const text=await this.readNote(file);await this.loadReferenceSources(file);const [preliminaries,outline]=await Promise.all([this.loadPreliminaries(file),this.loadOutline(file)]);
  if(this.unloaded||ticket!==this.renderTicket)return;let meta={};const fm=text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)/);if(fm)try{meta=parseYaml(fm[1])||{};}catch{}this.wordCounts.request(file);const result={...analyze(text,this.store.chapterHeadingLevel),meta,preliminaries,outline,bookmarks:bookmarks(text),mentions:mentionCounts(text,this.configFor(file.path).elements),sourceErrors:Object.fromEntries([...(this.referenceCache.get(file.path)||[])].filter(([,value])=>value.error).map(([id,value])=>[id,value.error]))};for(const leaf of this.app.workspace.getLeavesOfType(VIEW))leaf.view.render(file,result);
 }
 bookmarkProvider(){return this.app[Symbol.for('kimber.note-bookmark.v1')]||this.manuscriptBookmarks;}
 placeBookmark(editor,file){this.manuscriptBookmarks.remember(editor,{file});return this.placeBookmarkFor(file);}
 async placeBookmarkFor(file){const provider=this.bookmarkProvider();if(!provider){new Notice('Enable Note Bookmark to use bookmarks.');return;}try{await provider.place(file);}catch(error){new Notice(error.message);}}
 async readNote(file){let text;this.app.workspace.iterateAllLeaves?.(leaf=>{if(leaf.view instanceof MarkdownView&&leaf.view.file?.path===file.path)text=leaf.view.editor.getValue();});return text===undefined?this.app.vault.cachedRead(file):text;}
 resolveReference(path,source){const file=this.app.vault.getAbstractFileByPath(path)||this.app.metadataCache?.getFirstLinkpathDest(path,source);return file?.extension==='md'||file?.path?.endsWith('.md')?file:null;}
 async categorySettingsTypes(){
  const before=JSON.stringify(this.store.storyTypes);this.store.storyTypes=uniqueCategoryStyles(this.store.storyTypes,{},this.store);const seenNotes=new Set(),live=new Map();
  for(const [path,profile]of Object.entries(this.store.profiles)){
   if(!this.isAssigned(path)||!profile.referenceNote)continue;
   try{const file=this.resolveReference(profile.referenceNote,path);if(!file||seenNotes.has(file.path))continue;seenNotes.add(file.path);const text=await this.readNote(file),seen=new Set(),names=referenceHeadings(text).filter(h=>{if(h.level!==this.store.categoryHeadingLevel)return false;const key=categoryKey(h.heading);if(seen.has(key))return false;seen.add(key);return true;});
    const parsed=parseManuscriptReference(names.map(h=>'#'.repeat(this.store.categoryHeadingLevel)+' '+h.heading).join('\n'),file.path,this.store.storyTypes,{},this.store);
    for(const type of parsed.newTypes)if(!this.store.storyTypes.some(t=>categoryKey(t.name)===categoryKey(type.name)))this.store.storyTypes.push(type);
    for(const type of parsed.types){const key=categoryKey(type.name),style=this.store.storyTypes.find(t=>categoryKey(t.name)===key);if(style&&!live.has(key))live.set(key,style);}
   }catch(error){console.error('Manuscript category settings',error);}
  }
  if(JSON.stringify(this.store.storyTypes)!==before)this.persistSoon();return [...live.values()];
 }
 async loadReferenceSources(file){
  this.referenceLoads??=new Map();const token=(this.referenceLoads.get(file.path)||0)+1;this.referenceLoads.set(file.path,token);
  const profile=this.configFor(file.path),previous=this.referenceCache.get(file.path)?.get('manuscript'),loaded=new Map();
  if(profile.referenceNote){try{const source=this.resolveReference(profile.referenceNote,file.path);if(!source)throw Error('Reference note not found. Connect this manuscript’s reference note again.');const text=await this.readNote(source);if(this.referenceLoads.get(file.path)!==token)return;const signature=JSON.stringify([profile.referenceNote,this.store.storyTypes,profile.referenceTypes,this.store.categoryHeadingLevel,this.store.elementHeadingLevel]);
   if(previous?.text===text&&previous.signature===signature)loaded.set('manuscript',previous);
   else {const parsed=parseManuscriptReference(text,source.path,this.store.storyTypes,profile.referenceTypes,this.store);loaded.set('manuscript',{...parsed,text,signature});if(!parsed.error){for(const type of parsed.newTypes)this.store.storyTypes.push(type);if(JSON.stringify(profile.referenceTypes)!==JSON.stringify(parsed.mapping)||parsed.newTypes.length){profile.referenceTypes=parsed.mapping;this.persistSoon();}}}
  }catch(e){loaded.set('manuscript',{types:[],elements:[],error:e.message});}}
  if(this.referenceLoads.get(file.path)!==token)return;this.referenceCache.set(file.path,loaded);if(previous!==loaded.get('manuscript')){this.revision++;this.refreshEditors();}
 }
 chooseManuscriptReference(manuscript){new ReferenceNotePicker(this.app,async file=>{try{if(file.path===manuscript.path)throw Error('Choose a reference note separate from the manuscript.');const parsed=parseManuscriptReference(await this.readNote(file),file.path,this.store.storyTypes,{},this.store);if(parsed.error)throw Error(parsed.error);const profile=this.configFor(manuscript.path);profile.referenceNote=file.path;profile.referenceTypes=parsed.mapping;profile.categoryOrder=[];profile.cardOrder=[];profile.previewHeights={};profile.cardTypes={};profile.elements=[];this.referenceCache.delete(manuscript.path);for(const type of parsed.newTypes)this.store.storyTypes.push(type);await this.persist();this.changed();}catch(e){new Notice(e.message);}}).open();}
 reorderStoryElement(profile,entry,before){return reorderReferenceCard(profile,entry,before);}
 moveStoryElement(profile,entry,type,before){if(!profile.types.some(t=>t.id===type))return 'Choose a valid destination category.';if(entry.type!==type)return this.moveSourceCategory(profile,entry,type,before);reorderReferenceCard(profile,entry,before,type);return null;}
 async moveSourceCategory(profile,entry,type,before){try{const definition=profile.types.find(t=>t.id===type),file=this.resolveReference(profile.referenceNote,this.target()?.path||'');if(!file||!definition)return 'Reference note or category not found.';await this.updateReferenceNote(file,text=>moveManuscriptEntry(text,entry.sourceSection,entry.sourceHeading,definition.sourceSection,before?.sourceHeading||'',this.store));const nextKey=JSON.stringify([file.path,definition.sourceSection,entry.sourceHeading]);profile.previewHeights[nextKey]=profile.previewHeights[entry.sourceKey]||80;profile.categoryCollapsed[type]=false;this.referenceCache.delete(this.target()?.path);return null;}catch(error){return error.message;}}
 async referenceLeaf(file){
  let leaf;const active=this.app.workspace.getActiveViewOfType(MarkdownView);if(active?.file?.path===file.path&&active.leaf)leaf=active.leaf;
  this.app.workspace.iterateAllLeaves(candidate=>{if(!leaf&&(candidate.view instanceof MarkdownView&&candidate.view.file?.path===file.path||candidate.getViewState?.().state?.file===file.path))leaf=candidate;});
  if(!leaf){leaf=this.app.workspace.getLeaf('tab');await leaf.openFile(file);}else if(!(leaf.view instanceof MarkdownView))await leaf.openFile(file);
  await this.app.workspace.revealLeaf(leaf);this.app.workspace.setActiveLeaf?.(leaf,{focus:true});return leaf;
 }
 async openReference(path,heading=''){const parts=referenceParts(path),file=this.resolveReference(parts.note,this.target()?.path||'');if(!file){new Notice('Reference note not found.');return;}const leaf=await this.referenceLeaf(file),section=heading||parts.section;if(section&&leaf.view instanceof MarkdownView){await this.referenceSourceMode(leaf);const match=referenceHeadings(leaf.view.editor.getValue()).find(h=>h.heading===section);if(match){const line=leaf.view.editor.getValue().slice(0,match.from).split('\n').length-1,pos={line,ch:0};leaf.view.editor.setCursor(pos);leaf.view.editor.scrollIntoView({from:pos,to:pos},true);leaf.view.editor.focus();}}return leaf;}
 async referenceSourceMode(leaf){if(leaf.view.getMode?.()==='preview'){const state=leaf.getViewState();await leaf.setViewState({...state,state:{...state.state,mode:'source'}});}}
 async openStoryReference(manuscript,entry){const file=this.resolveReference(entry.sourcePath,manuscript.path);if(!file){new Notice('Reference note not found.');return;}const leaf=await this.referenceLeaf(file);await this.referenceSourceMode(leaf);if(!(leaf.view instanceof MarkdownView))return;const editor=leaf.view.editor,parsed=parseManuscriptReference(editor.getValue(),file.path,this.store.storyTypes,{},this.store),current=parsed.elements.find(e=>e.sourceSection===entry.sourceSection&&e.sourceHeading===entry.sourceHeading);if(!current){new Notice('That story element heading was changed or removed.');this.schedule();return;}const pos={line:current.sourceLine,ch:0};editor.setCursor(pos);editor.scrollIntoView({from:pos,to:pos},true);editor.focus();}
 async editStoryElement(manuscript,entry){try{await this.loadReferenceSources(manuscript);const profile=this.configFor(manuscript.path),current=profile.elements.find(e=>e.sourceKey===entry.sourceKey);if(!current)throw Error('This story element changed in the reference note. Try opening its editor again.');new AddReferenceEntry(this.app,this,manuscript,profile.types,{...current}).open();}catch(error){new Notice(error.message);}}
 async editReferenceEntry(manuscript,entry,type,name,aliases,description,image){
  if((entry.categoryLevel||1)!==this.store.categoryHeadingLevel||(entry.elementLevel||2)!==this.store.elementHeadingLevel)throw Error('Heading level settings changed. Reopen the story element editor.');
  const profile=this.configFor(manuscript.path);if(profile.referenceNote!==entry.sourcePath)throw Error('The reference note connection changed. Reopen the story element editor.');const definition=profile.types.find(t=>t.id===type),file=this.resolveReference(profile.referenceNote,manuscript.path);if(!definition||!file)throw Error('Reference note or category not found.');
  const thumbnail=imagePath(image);if(image&&!thumbnail)throw Error('Choose an image file from the vault.');if(thumbnail&&!this.app.vault.getAbstractFileByPath(thumbnail)&&!this.app.metadataCache?.getFirstLinkpathDest(thumbnail,file.path))throw Error('That image is no longer in the vault. Choose an image again.');
  await this.updateReferenceNote(file,text=>updateManuscriptEntry(text,entry,{name,section:definition.sourceSection,aliases,description,image:thumbnail}));
  const key=JSON.stringify([file.path,definition.sourceSection,name]),oldKey=entry.sourceKey;profile.previewHeights[key]=profile.previewHeights[oldKey]||80;if(key!==oldKey){delete profile.previewHeights[oldKey];profile.cardOrder=entry.sourceSection===definition.sourceSection?profile.cardOrder.map(k=>k===oldKey?key:k):profile.cardOrder.filter(k=>k!==oldKey);}
  this.referenceCache.delete(manuscript.path);await this.loadReferenceSources(manuscript);this.changed();await this.render();
 }
 async deleteReferenceEntry(manuscript,entry){
  if((entry.categoryLevel||1)!==this.store.categoryHeadingLevel||(entry.elementLevel||2)!==this.store.elementHeadingLevel)throw Error('Heading level settings changed. Reopen the story element editor.');
  const profile=this.configFor(manuscript.path);if(profile.referenceNote!==entry.sourcePath)throw Error('The reference note connection changed. Reopen the story element editor.');const file=this.resolveReference(entry.sourcePath,manuscript.path);if(!file)throw Error('Reference note not found.');
  await this.updateReferenceNote(file,text=>deleteManuscriptEntry(text,entry));
  for(const [path,raw]of Object.entries(this.store.profiles))if(raw.referenceNote===file.path){raw.cardOrder=(raw.cardOrder||[]).filter(key=>key!==entry.sourceKey);if(raw.previewHeights)delete raw.previewHeights[entry.sourceKey];if(raw.cardTypes)delete raw.cardTypes[entry.sourceKey];this.referenceCache.delete(path);}
  await this.loadReferenceSources(manuscript);this.changed();await this.render();
 }
 async updateReferenceNote(file,transform){
  // An open editor owns unsaved text. Edit its buffer rather than overwriting the disk.
  let view;this.app.workspace.iterateAllLeaves?.(leaf=>{if(leaf.view instanceof MarkdownView&&leaf.view.file?.path===file.path)view=leaf.view;});
  if(view){const before=view.editor.getValue(),after=transform(before);if(after!==before)view.editor.replaceRange(after,{line:0,ch:0},view.editor.offsetToPos(before.length));}
  else await this.app.vault.process(file,transform);
 }
 async addReferenceEntry(manuscript,type,name,aliases=[],description='',image=''){
  const thumbnail=imagePath(image);if(image&&!thumbnail)throw Error('Choose an image file from the vault.');if(thumbnail&&!this.app.vault.getAbstractFileByPath(thumbnail))throw Error('That image is no longer in the vault. Choose an image again.');
  if(/[\r\n\[\]#]/.test(name))throw Error('Use a single heading name without # or brackets.');
  const profile=this.configFor(manuscript.path),definition=profile.types.find(t=>t.id===type);if(!profile.referenceNote||!definition)throw Error('Connect this manuscript’s reference note first.');
  const file=this.resolveReference(profile.referenceNote,manuscript.path);if(!file)throw Error('Reference note not found.');
  await this.updateReferenceNote(file,text=>appendReferenceEntry(text,definition.sourceSection,name,aliases,description,thumbnail,this.store));this.referenceCache.delete(manuscript.path);await this.loadReferenceSources(manuscript);this.changed();await this.render();
 }
 async uniqueNote(path,text){
  path=normalizePath(path);if(!path||path.split('/').some(part=>part==='..'||part==='.')||/[:\r\n]/.test(path))throw Error('Use a vault-relative note path.');
  const folder=path.includes('/')?path.slice(0,path.lastIndexOf('/')):'';if(folder){let current='';for(const part of folder.split('/')){current=current?current+'/'+part:part;if(!this.app.vault.getAbstractFileByPath(current))await this.app.vault.createFolder(current);}}
  const base=path.replace(/\.md$/i,'');let candidate=base+'.md',number=2;while(this.app.vault.getAbstractFileByPath(candidate))candidate=base+' '+(number++)+'.md';
  return this.app.vault.create(candidate,text);
 }
 async editPreliminarySection(manuscript,path,section,markdown){return this.editProcessNoteSection(manuscript,'preliminaries',path,section,markdown);}
 async editOutlineSection(manuscript,path,section,markdown){return this.editProcessNoteSection(manuscript,'itinerary',path,section,markdown);}
 async editProcessNoteSection(manuscript,id,path,section,markdown){const profile=this.configFor(manuscript.path),kind=id==='itinerary'?'outline':'preliminaries',binding=processFor(profile)[id==='itinerary'?'outlineNote':'preliminariesNote'],file=this.resolveReference(path,manuscript.path),linked=binding?this.resolveReference(binding,manuscript.path):null;if(!file||!linked||file.path!==linked.path)throw Error('The linked '+kind+' note changed or is missing. Reopen its card before saving.');await this.updateReferenceNote(file,text=>updatePreliminarySection(text,section,markdown));this.schedule();await this.render();}
 async loadOutline(manuscript){const path=processFor(this.configFor(manuscript.path)).outlineNote;if(!path)return null;try{const file=this.resolveReference(path,manuscript.path);if(!file)return {error:'Outline note not found. Choose another note or disconnect it.'};return {path:file.path,sections:outlineSections(await this.readNote(file))};}catch{return {error:'Could not read the outline note.'};}}
 async loadPreliminaries(manuscript){const path=processFor(this.configFor(manuscript.path)).preliminariesNote;if(!path)return null;try{const file=this.resolveReference(path,manuscript.path);if(!file)return {error:'Preliminaries note not found. Choose another note or disconnect it.'};return {path:file.path,sections:preliminariesSections(await this.readNote(file))};}catch{return {error:'Could not read the preliminaries note.'};}}
 connectProcessNote(manuscript,id,note){connectProcessNote(this.configFor(manuscript.path),id,note.path);this.changed();}
 connectPreliminaries(manuscript,note){connectPreliminaries(this.configFor(manuscript.path),note.path);this.changed();}
 templateFolder(){return normalizePath(this.store.templateFolder.trim()||'templates');}
 async createOutlineTemplate(){const folder=this.templateFolder(),file=await this.uniqueNote(folder+'/outline template.md',OUTLINE_TEMPLATE);await this.openReference(file.path);new Notice('Outline template created.');return file;}
 async createPreliminariesTemplate(){const folder=this.templateFolder(),file=await this.uniqueNote(folder+'/preliminaries template.md',PRELIMINARIES_TEMPLATE);await this.openReference(file.path);new Notice('Preliminaries template created.');return file;}
 async createManuscriptTemplate(){const folder=this.templateFolder(),file=await this.uniqueNote(folder+'/manuscript template.md',manuscriptTemplate(this.store));await this.openReference(file.path);new Notice('Manuscript template created.');return file;}
 async createReferenceTemplate(){const folder=this.templateFolder(),file=await this.uniqueNote(folder+'/reference template.md',referenceTemplateHeadings(REFERENCE_TEMPLATE,this.store));this.store.referenceTemplate=file.path;await this.persist();await this.openReference(file.path);new Notice('Reference template created.');return file;}
 async createReferenceSheet(manuscript){const profile=this.configFor(manuscript.path),templateFile=this.resolveReference(this.store.referenceTemplate,manuscript.path),template=templateFile?await this.readNote(templateFile):referenceTemplateHeadings(REFERENCE_TEMPLATE,this.store),file=await this.uniqueNote(manuscript.path.replace(/\.md$/i,'')+' reference.md',template);profile.referenceNote=file.path;profile.referenceTypes={};this.referenceCache.delete(manuscript.path);await this.persist();this.changed();await this.openReference(file.path);return file;}
 async jumpToMention(file,entry){
  if(!this.app.vault.getAbstractFileByPath(file.path)){new Notice('Manuscript note not found.');return;}
  let leaf;const active=this.app.workspace.getActiveViewOfType(MarkdownView);
  if(active?.file?.path===file.path)leaf=active.leaf;
  if(!leaf)this.app.workspace.iterateAllLeaves(candidate=>{if(!leaf&&candidate.view instanceof MarkdownView&&candidate.view.file?.path===file.path)leaf=candidate;});
  if(!leaf){leaf=this.app.workspace.getLeaf('tab');await leaf.openFile(file);}
  await this.app.workspace.revealLeaf(leaf);
  if(leaf.view.getMode?.()==='preview'){const state=leaf.getViewState();await leaf.setViewState({...state,state:{...state.state,mode:'source'}});}
  if(!(leaf.view instanceof MarkdownView))return;
  const editor=leaf.view.editor,text=editor.getValue(),offset=editor.posToOffset(editor.getCursor('to')),match=nextMention(text,entry,offset);
  if(!match){new Notice(`No mentions of ${entry.term} in this manuscript.`);this.schedule();return;}
  const from=editor.offsetToPos(match.from),to=editor.offsetToPos(match.to);editor.setSelection(from,to);editor.scrollIntoView({from,to},true);editor.focus();
 }
 async jumpToBookmark(file){const provider=this.bookmarkProvider();if(!provider){new Notice('Enable Note Bookmark to use bookmarks.');return;}try{await provider.jump(file);}catch(error){new Notice(error.message);}}
 refreshEditors(){this.app.workspace.iterateAllLeaves(leaf=>{if(leaf.view instanceof MarkdownView)leaf.view.editor?.cm?.dispatch({effects:refresh.of(null)});});}
 persistSoon(){if(!this.cardSaveTimer)this.cardSaveTimer=setTimeout(()=>{this.cardSaveTimer=null;this.persist();},600);}
 persist(){const snapshot=JSON.parse(JSON.stringify(this.store));this.saveChain=this.saveChain.catch(()=>{}).then(()=>this.saveData(snapshot)).catch(error=>{console.error(error);new Notice('Manuscript settings could not be saved.');});return this.saveChain;}
 changed(){this.revision++;this.persist();this.refreshEditors();this.schedule();}
 async open(){const active=this.heldFile()||this.app.workspace.getActiveViewOfType(MarkdownView)?.file;if(active?.extension==='md'){await this.setSidebarPin(active.path,true);await this.wordCounts.flush(active);}let leaf=this.app.workspace.getLeavesOfType(VIEW)[0];if(!leaf){leaf=this.app.workspace.getRightLeaf(false);if(!leaf)return;await leaf.setViewState({type:VIEW,active:true});}this.app.workspace.revealLeaf(leaf);this.schedule();}
 onunload(){this.unloaded=true;this.renderTicket++;clearTimeout(this.midnightTimer);this.cardDragCancel?.();if(this.cardSaveTimer){clearTimeout(this.cardSaveTimer);this.persist();}this.referenceLoads?.clear();this.referenceCache?.clear();this.wordCounts?.stop();clearTimeout(this.timer);clearTimeout(this.dailySaveTimer);if(this.dailySaveTimer)this.persist();}
};
