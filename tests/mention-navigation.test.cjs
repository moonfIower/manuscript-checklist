const {test}=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const {nextMention,mentionCounts}=require('../src/analyzer');
test('next mention follows manuscript order, includes aliases, skips current selection and wraps',()=>{
 const entry={term:'Cassandra',aliases:['Cass','Cass Vale'],type:'character'},text='Cassandra met Cass Vale. Then CASS.';
 let match=nextMention(text,entry);assert.equal(text.slice(match.from,match.to),'Cassandra');
 match=nextMention(text,entry,match.to);assert.equal(text.slice(match.from,match.to),'Cass Vale');
 match=nextMention(text,entry,match.to);assert.equal(text.slice(match.from,match.to),'CASS');
 assert.equal(nextMention(text,entry,match.to).from,0);assert.deepEqual(mentionCounts(text,[entry]),[3]);
});
test('navigation uses exact source offsets, exclusions and whole-word boundaries',()=>{
 const entry={term:'Cass',type:'character'},text='---\r\nname: Cass\r\n---\r\n<!-- Cass -->\r\nCassette\r\n```\r\nCass\r\n```\r\n😀 CASS';
 const match=nextMention(text,entry);assert.equal(match.from,text.lastIndexOf('CASS'));assert.equal(text.slice(match.from,match.to),'CASS');assert.equal(nextMention('Cassette',entry),null);
});
test('click navigation reuses manuscript pane from a reference note, reads live edits and selects successive mentions',async()=>{
 const original=Module._load;class MarkdownView{};
 Module._load=function(id,...args){if(id==='obsidian')return {normalizePath:value=>value.replace(/\\/g,'/').replace(/\/+/g,'/').replace(/^\/|\/$/g,'').normalize(),Plugin:class{},MarkdownView,FuzzySuggestModal:class{},SuggestModal:class{},Modal:class{},ItemView:class{},PluginSettingTab:class{},Setting:class{},Notice:class{},editorInfoField:{}};if(id==='@codemirror/view')return {WidgetType:class{},EditorView:{},ViewPlugin:{},Decoration:{}};if(id==='@codemirror/state')return {StateEffect:{define:()=>({})}};return original.call(this,id,...args)};
 try{
  const Plugin=require('../main.js'),plugin=new Plugin(),file={path:'Novel.md'},entry={term:'Cassandra',aliases:['Cass'],type:'character'};
  const view=new MarkdownView(),reference=new MarkdownView();view.file=file;reference.file={path:'Reference.md'};let active=reference,text='Cassandra met Cass.',end=0,selection,focused=0,revealed=0,opened=0;
  view.editor={getValue:()=>text,getCursor:()=>({line:0,ch:end}),posToOffset:p=>p.ch,offsetToPos:offset=>({line:0,ch:offset}),setSelection:(from,to)=>{selection={from,to};end=to.ch},scrollIntoView:range=>assert.deepEqual(range,selection),focus:()=>focused++};
  const leaf={view};view.leaf=leaf;plugin.app={vault:{getAbstractFileByPath:()=>file},workspace:{getActiveViewOfType:()=>active,iterateAllLeaves:fn=>fn(leaf),getLeaf:()=>{opened++;throw Error('Should reuse existing manuscript')},revealLeaf:async chosen=>{assert.equal(chosen,leaf);revealed++;active=view}}};
  await plugin.jumpToMention(file,entry);assert.equal(text.slice(selection.from.ch,selection.to.ch),'Cassandra');
  await plugin.jumpToMention(file,entry);assert.equal(text.slice(selection.from.ch,selection.to.ch),'Cass');
  await plugin.jumpToMention(file,entry);assert.equal(selection.from.ch,0);
  text='Updated Cass';await plugin.jumpToMention(file,entry);assert.equal(selection.from.ch,8);assert.equal(selection.to.ch,12);assert.equal(opened,0);assert.equal(focused,4);assert.equal(revealed,4);
 }finally{Module._load=original;}
});
test('closed manuscript opens in a new tab; reading mode switches to editable text; missing matches are safe',async()=>{
 const original=Module._load,notices=[];class MarkdownView{};
 Module._load=function(id,...args){if(id==='obsidian')return {normalizePath:value=>value.replace(/\\/g,'/').replace(/\/+/g,'/').replace(/^\/|\/$/g,'').normalize(),Plugin:class{},MarkdownView,FuzzySuggestModal:class{},SuggestModal:class{},Modal:class{},ItemView:class{},PluginSettingTab:class{},Setting:class{},Notice:class{constructor(message){notices.push(message)}},editorInfoField:{}};if(id==='@codemirror/view')return {WidgetType:class{},EditorView:{},ViewPlugin:{},Decoration:{}};if(id==='@codemirror/state')return {StateEffect:{define:()=>({})}};return original.call(this,id,...args)};
 try{
  // Each test loads its own Obsidian view class.
  delete require.cache[require.resolve('../main.js')];const Plugin=require('../main.js'),plugin=new Plugin(),file={path:'Novel.md'},entry={term:'Cass',type:'character'},view=new MarkdownView();view.file=file;let mode='preview',opened=0,selected=0,scheduled=0;
  view.getMode=()=>mode;view.editor={getValue:()=> 'Nothing here',getCursor:()=>({line:0,ch:0}),posToOffset:()=>0,setSelection:()=>selected++};
  const leaf={view,openFile:async f=>{assert.equal(f,file);opened++},getViewState:()=>({type:'markdown',state:{file:file.path,mode:'preview'}}),setViewState:async state=>{assert.equal(state.state.file,file.path);mode=state.state.mode}};
  plugin.schedule=()=>scheduled++;plugin.app={vault:{getAbstractFileByPath:()=>file},workspace:{getActiveViewOfType:()=>null,iterateAllLeaves:()=>{},getLeaf:type=>{assert.equal(type,'tab');return leaf},revealLeaf:async()=>{}}};
  await plugin.jumpToMention(file,entry);assert.equal(opened,1);assert.equal(mode,'source');assert.equal(selected,0);assert.equal(scheduled,1);assert.match(notices.at(-1),/No mentions/);
 }finally{Module._load=original;delete require.cache[require.resolve('../main.js')];}
});
