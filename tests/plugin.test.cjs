const {test}=require('node:test');const assert=require('node:assert/strict');const Module=require('node:module');
test('plugin registers independently and reads unsaved editor text',async()=>{
 const original=Module._load,registrations=[],extensions=[];const userEvent=Symbol();
 class Plugin{registerInterval(id){clearInterval(id)}register(){}registerView(id){registrations.push(id)}addSettingTab(){}addRibbonIcon(){}addCommand(){}registerEditorExtension(e){assert.ok(e);extensions.push(e)}registerEvent(){}async loadData(){return null}}
 class MarkdownView{}
 Module._load=function(id,...rest){if(id==='obsidian')return {parseYaml:()=>({word_goal:42}),normalizePath:value=>value.replace(/\\/g,'/').replace(/\/+/g,'/').replace(/^\/|\/$/g,'').normalize(),Plugin,MarkdownView,FuzzySuggestModal:class{},SuggestModal:class{},Modal:class{},ItemView:class{},PluginSettingTab:class{},Setting:class{},Notice:class{},editorInfoField:{}};if(id==='@codemirror/view')return {WidgetType:class{},EditorView:{domEventHandlers:()=>({})},ViewPlugin:{fromClass:Class=>({Class})},Decoration:{}};if(id==='@codemirror/state')return {Transaction:{userEvent},StateEffect:{define:()=>({of:()=>({})})}};return original.call(this,id,...rest)};
 try{const Entry=require('../main.js'),p=new Entry();const file={path:'Novel.md',extension:'md',basename:'Novel'},editor=new MarkdownView();editor.file=file;editor.editor={getValue:()=> '## Chapter\nUnsaved words'};let displayed;const saves=[];p.saveData=async data=>saves.push(data);
 p.app={workspace:{on:()=>({}),onLayoutReady:()=>{},getActiveViewOfType:()=>editor,iterateAllLeaves:fn=>fn({view:editor}),getLeavesOfType:()=>[{view:{render:(f,r)=>{displayed=r}}}]},vault:{on:()=>({}),cachedRead:()=>{throw Error('Should read live editor')}}};await p.onload();p.store.assigned['Novel.md']=true;assert.deepEqual(registrations,['manuscript-checklist-sidebar']);assert.equal(extensions.filter(e=>e.Class?.prototype.build).length,2);await p.render();assert.equal(displayed.total,2);const originalText=editor.editor.getValue;editor.editor.getValue=()=> '\uFEFF---\nword_goal: 42\n---\nTwo words';await p.render();assert.equal(displayed.meta.word_goal,42);editor.editor.getValue=originalText;
 const tracker=extensions.find(e=>e.Class&&!e.Class.prototype.build);assert.ok(tracker);const instance=new tracker.Class();
 const day=require('../src/daily').localDay();assert.equal(p.config.dailyWords[day]||0,0);
 const transaction=(text,event,from,to)=>({docChanged:true,annotation:key=>key===userEvent?event:undefined,state:{field:()=>({file:editor.file}),doc:{toString:()=>text}},changes:{iterChanges:callback=>callback(0,0,from,to)}});
 const typed=transaction('hello','input.type',0,5);instance.update({docChanged:true,transactions:[typed]});instance.update({docChanged:true,transactions:[typed]});assert.equal(p.config.dailyWords[day],1);
 instance.update({docChanged:true,transactions:[transaction('hello pasted words','input.paste',6,18)]});assert.equal(p.config.dailyWords[day],3);
 for(const event of ['undo','redo','delete.backward','input.move.bookmark'])instance.update({docChanged:true,transactions:[transaction('new extra text',event,0,14)]});assert.equal(p.config.dailyWords[day],3);
 
 p.config.goal=100000;p.store.profiles['Novel.md'].elements.push({term:'hero',type:'character',enabled:true});p.changed();await p.saveChain;
 editor.file={path:'Second.md',extension:'md',basename:'Second'};p.store.assigned['Second.md']=true;await p.render();assert.equal(p.config.goal,80000);assert.equal(p.config.elements.length,0);
 p.config.goal=60000;p.changed();await p.saveChain;assert.equal(saves.at(-1).profiles['Novel.md'].goal,100000);assert.equal(saves.at(-1).profiles['Second.md'].goal,60000);
 editor.file=file;assert.equal(p.config.goal,100000);assert.deepEqual(p.config.elements,[]);
 p.app.vault.getAbstractFileByPath=path=>path===file.path?file:null;
 p.router.routeActive=async()=>{};await p.setKeepOpen(file.path,true);
 editor.file={path:'Reference.md',extension:'md'};editor.editor.getValue=()=> 'Reference hero hero';
 p.app.vault.cachedRead=async manuscript=>{assert.equal(manuscript.path,file.path);return '## Chapter\nhero met HERO';};
 await p.render();assert.equal(p.target().path,file.path);assert.deepEqual(displayed.mentions,[]);assert.equal(displayed.total,3);assert.equal(p.config.goal,100000);assert.equal(p.store.profiles['Reference.md'],undefined);
 await p.setKeepOpen(file.path,false);assert.equal(p.target().path,'Reference.md');assert.equal(p.config,p.emptyConfig);p.onunload();
 }finally{Module._load=original;}
});
