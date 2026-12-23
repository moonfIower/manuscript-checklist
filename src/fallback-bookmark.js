'use strict';
const {MarkdownView,Notice,editorInfoField}=require('obsidian');
const {ViewPlugin,Decoration,EditorView}=require('@codemirror/view');
const {bookmarks,bookmarkEdit,legacyBookmark,MARKER}=require('./bookmark');
const {BookmarkWidget}=require('./bookmark-widget');
class ManuscriptBookmarks {
 constructor(plugin){this.plugin=plugin;this.app=plugin.app;this.cursors=new Map();}
 remember(editor,info){if(info?.file?.extension!=='md'||!editor?.getCursor)return;this.cursors.set(info.file.path,editor.getCursor());if(info instanceof MarkdownView)this.lastEditor=info;}
 target(){return this.app.workspace.getActiveViewOfType(MarkdownView)?.file||this.lastEditor?.file||null;}
 async read(file){let text;this.app.workspace.iterateAllLeaves(leaf=>{if(leaf.view instanceof MarkdownView&&leaf.view.file?.path===file.path)text=leaf.view.editor.getValue();});return text===undefined?this.app.vault.cachedRead(file):text;}
 async editorFor(file){if(!this.plugin.isAssigned(file?.path))throw Error('Assign this note as a manuscript to use its bookmark.');if(!file||file.extension!=='md')throw Error('Open a Markdown note first.');let leaf;const active=this.app.workspace.getActiveViewOfType(MarkdownView);if(active?.file?.path===file.path)leaf=active.leaf;this.app.workspace.iterateAllLeaves(candidate=>{if(!leaf&&(candidate.view instanceof MarkdownView&&candidate.view.file?.path===file.path||candidate.getViewState?.().state?.file===file.path))leaf=candidate;});if(!leaf){leaf=this.app.workspace.getLeaf('tab');await leaf.openFile(file);}else if(!(leaf.view instanceof MarkdownView))await leaf.openFile(file);if(leaf.view.getMode?.()==='preview'){const state=leaf.getViewState();await leaf.setViewState({...state,state:{...state.state,mode:'source'}});}if(!(leaf.view instanceof MarkdownView))throw Error('Open this note in a Markdown editor.');return leaf;}
 async place(file){const leaf=await this.editorFor(file),editor=leaf.view.editor,pos=this.cursors.get(file.path)||editor.getCursor();const edit=bookmarkEdit(editor.getValue(),Math.min(pos.line,editor.lastLine?.()??editor.lineCount()-1));this.applyEditor(editor,edit);await this.app.workspace.revealLeaf(leaf);editor.focus();this.remember(editor,leaf.view);this.changed(file);}
 applyEditor(editor,edit){if(edit.from===edit.to&&!edit.insert)return;if(editor.cm){this.applyBookmark(editor.cm,edit);return;}editor.replaceRange(edit.insert,editor.offsetToPos(edit.from),editor.offsetToPos(edit.to),'note-bookmark-move');if(edit.line!==undefined){const pos={line:edit.line,ch:0};editor.setCursor(pos);editor.scrollIntoView({from:pos,to:pos},true);}}
 applyBookmark(view,edit){if(edit.from===edit.to&&!edit.insert)return;view.dispatch({changes:{from:edit.from,to:edit.to,insert:edit.insert},userEvent:'input.move.bookmark'});const line=view.state.doc.line(Math.min(view.state.doc.lines,edit.line+1));view.dispatch({selection:{anchor:line.from},effects:EditorView.scrollIntoView(line.from,{y:'center'})});view.focus();this.changed();}
 async jump(file){const leaf=await this.editorFor(file),editor=leaf.view.editor,marker=bookmarks(editor.getValue())[0];if(!marker){new Notice('This note has no bookmark.');return;}await this.app.workspace.revealLeaf(leaf);this.app.workspace.setActiveLeaf?.(leaf,{focus:true});const pos={line:marker.line,ch:0};editor.setCursor(pos);editor.scrollIntoView({from:pos,to:pos},true);editor.focus();}
 convert(editor,file){if(!this.plugin.isAssigned(file?.path)){new Notice('Assign this note as a manuscript to use its bookmark.');return;}const found=legacyBookmark(editor.getValue());if(!found){new Notice('No old BOOKMARK heading found.');return;}if(bookmarks(editor.getValue()).length){new Notice('This note already has a bookmark. Remove it before converting the old heading.');return;}editor.replaceRange(MARKER,{line:found.line,ch:0},{line:found.line,ch:editor.getLine(found.line).length});this.changed(file);}

 changed(){this.plugin.revision++;this.plugin.schedule();this.plugin.refreshEditors();}
}
function registerManuscriptBookmarks(plugin){
 const service=new ManuscriptBookmarks(plugin);plugin.manuscriptBookmarks=service;
 plugin.registerEditorExtension(ViewPlugin.fromClass(class {
  constructor(view){this.view=view;this.revision=plugin.revision;this.decorations=this.build(view);}
  build(view){const file=view.state.field(editorInfoField,false)?.file;if(plugin.app[Symbol.for('kimber.note-bookmark.v1')]||!file||!plugin.isAssigned(file.path))return Decoration.none;return Decoration.set(bookmarks(view.state.doc.toString()).map(b=>Decoration.replace({widget:new BookmarkWidget(service,b.from),inclusive:false}).range(b.from,b.to)),true);}
  update(update){if(update.docChanged||this.revision!==plugin.revision){this.revision=plugin.revision;if(service.bookmarkDrag?.view===update.view)for(const transaction of update.transactions)service.bookmarkDrag.from=transaction.changes.mapPos(service.bookmarkDrag.from,1);this.decorations=this.build(update.view);}}
  destroy(){if(service.bookmarkDrag?.view===this.view)service.bookmarkDrag.cancel?.();}
 },{decorations:value=>value.decorations}));
 for(const event of ['editor-change','editor-selection-change'])plugin.registerEvent(plugin.app.workspace.on(event,(editor,info)=>service.remember(editor,info)));
 plugin.register(()=>service.bookmarkDrag?.cancel?.());return service;
}
module.exports={ManuscriptBookmarks,registerManuscriptBookmarks};
