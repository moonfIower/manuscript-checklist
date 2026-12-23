const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('footer resize grip expands description, saves height and cleans up pointer listeners; Escape cancels',()=>{
 const source=fs.readFileSync(require.resolve('../src/plugin.js'),'utf8'),start=source.indexOf('function descriptionResize('),end=source.indexOf('class ManuscriptView',start);
 const resize=vm.runInNewContext(source.slice(start,end)+'\ndescriptionResize');
 const listeners={},handlers={},win={addEventListener:(key,fn)=>{listeners[key]=fn},removeEventListener:key=>{delete listeners[key]}};
 const grip={createSpan(){},focus(){},ownerDocument:{defaultView:win},addEventListener:(key,fn)=>{handlers[key]=fn}};
 const footer={createEl:(tag,options)=>{assert.equal(tag,'button');assert.equal(options.type,'button');return grip}};
 const paragraph={style:{},getBoundingClientRect:()=>({height:parseInt(paragraph.style.height)||80})},entry={term:'Cass',descriptionHeight:80};let saved=0;
 const plugin={persist(){saved++},persistSoon(){saved++}};resize(footer,paragraph,entry,plugin);
 const event=extra=>({preventDefault(){},stopPropagation(){},...extra});
 handlers.mousedown(event({button:0,clientY:100}));listeners.mousemove(event({clientY:180}));assert.equal(entry.descriptionHeight,160);listeners.mouseup(event({type:'mouseup'}));assert.equal(saved,1);assert.deepEqual(Object.keys(listeners),[]);assert.equal(plugin.cardDragCancel,null);
 handlers.keydown(event({key:'ArrowDown'}));assert.equal(entry.descriptionHeight,176);
 handlers.mousedown(event({button:0,clientY:100}));listeners.mousemove(event({clientY:200}));listeners.keydown(event({type:'keydown',key:'Escape'}));assert.equal(entry.descriptionHeight,176);assert.deepEqual(Object.keys(listeners),[]);
});
