'use strict';
const {defaultMarkdownParser:parser,defaultMarkdownSerializer:serializer,schema}=require('prosemirror-markdown');
const {EditorState}=require('prosemirror-state');
const {EditorView}=require('prosemirror-view');
const {toggleMark,baseKeymap,chainCommands}=require('prosemirror-commands');
const {wrapInList,splitListItem,liftListItem,sinkListItem}=require('prosemirror-schema-list');
const {keymap}=require('prosemirror-keymap');
const {history,undo,redo}=require('prosemirror-history');
// Extended Obsidian syntax stays in source mode rather than being rewritten by a CommonMark editor.
function requiresSource(text){return /\[\[|%%|^\s*>\s*\[!|^\s*[-*+]\s+\[[ xX]\]|^\s*\|.*\||^.*\|.*\n\s*\|?\s*:?-{3}|\$\$|==[^=\n]+==|~~|<\/?[A-Za-z!]|^\[\^|\[\^[^\]]+\]/m.test(text);}
class DescriptionEditor {
 constructor(parent,value){
  this.original=value;this.changed=false;this.root=parent.createDiv({cls:'mc-description-editor'});const toolbar=this.root.createDiv({cls:'mc-description-toolbar',attr:{role:'toolbar','aria-label':'Description formatting'}});this.buttons=[];
  const command=(label,text,run)=>{const button=toolbar.createEl('button',{type:'button',text,attr:{type:'button','aria-label':label}});button.addEventListener('mousedown',event=>event.preventDefault());button.onclick=()=>{if(this.view){run(this.view.state,this.view.dispatch,this.view);this.view.focus();}};this.buttons.push(button);return button;};
  command('Bold','B',toggleMark(schema.marks.strong)).style.fontWeight='700';command('Italic','I',toggleMark(schema.marks.em)).style.fontStyle='italic';command('Bullet list','• List',chainCommands(wrapInList(schema.nodes.bullet_list),liftListItem(schema.nodes.list_item)));command('Numbered list','1. List',chainCommands(wrapInList(schema.nodes.ordered_list),liftListItem(schema.nodes.list_item)));
  this.toggle=toolbar.createEl('button',{attr:{type:'button'},type:'button',text:'Markdown',cls:'mc-description-mode'});this.toggle.onclick=()=>this.setMode(!this.sourceMode);
  this.notice=this.root.createDiv({cls:'mc-muted mc-description-editor-notice'});this.surface=this.root.createDiv({cls:'mc-rich-description'});this.source=this.root.createEl('textarea',{placeholder:'Write a description...',attr:{'aria-label':'Description Markdown'}});this.source.rows=7;this.source.value=value;this.source.addEventListener('input',()=>{this.changed=true;});this.setMode(requiresSource(value)||!this.root.ownerDocument.createTextNode);
 }
 setMode(source){
  if(!source&&requiresSource(this.source.value)){this.notice.setText('This description uses extended Obsidian formatting. Use Markdown to keep that formatting intact.');return;}
  if(source&&this.view){this.source.value=this.changed?serializer.serialize(this.view.state.doc):this.original;this.view.destroy();this.view=null;this.surface.empty();}
  this.sourceMode=source;this.source.hidden=!source;this.surface.hidden=source;this.toggle.setText(source?'Formatted':'Markdown');for(const button of this.buttons)button.disabled=source;
  this.notice.setText(source&&requiresSource(this.source.value)?'This description uses extended Obsidian formatting. Use Markdown to keep that formatting intact.':'');
  if(!source){const state=EditorState.create({doc:parser.parse(this.source.value),plugins:[history(),keymap({'Mod-b':toggleMark(schema.marks.strong),'Mod-i':toggleMark(schema.marks.em),'Mod-z':undo,'Mod-Shift-z':redo,Enter:splitListItem(schema.nodes.list_item),Tab:sinkListItem(schema.nodes.list_item),'Shift-Tab':liftListItem(schema.nodes.list_item)}),keymap(baseKeymap)]});this.view=new EditorView(this.surface,{state,attributes:{'aria-label':'Description',role:'textbox','aria-multiline':'true'},dispatchTransaction:transaction=>{if(transaction.docChanged)this.changed=true;this.view.updateState(this.view.state.apply(transaction));}});}
 }
 getValue(){if(this.sourceMode)return this.source.value;if(!this.changed)return this.original;return serializer.serialize(this.view.state.doc);}
 destroy(){this.view?.destroy();this.view=null;}
}
module.exports={DescriptionEditor,requiresSource};
