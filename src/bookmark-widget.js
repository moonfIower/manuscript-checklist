'use strict';
const {WidgetType}=require('@codemirror/view');
const {Notice,setIcon}=require('obsidian');
const {bookmarks,bookmarkEdit}=require('./bookmark');
const {noTooltips}=require('./support');
class BookmarkWidget extends WidgetType {
 constructor(plugin,from){super();this.plugin=plugin;this.from=from;}
 eq(other){return other.from===this.from;}
 toDOM(view){
  const document=view.dom.ownerDocument,row=document.createElement('span');row.className='mc-native-bookmark-marker';row.setAttribute('contenteditable','false');
  const handle=document.createElement('span');handle.className='mc-native-bookmark-handle';handle.tabIndex=0;handle.setAttribute('role','button');handle.setAttribute('aria-label','Bookmark: drag to another line');
  const icon=document.createElement('span');icon.className='mc-native-bookmark-icon';icon.setAttribute('aria-hidden','true');setIcon(icon,'bookmark');handle.append(icon,document.createTextNode('Bookmark'));
  handle.addEventListener('mousedown',event=>{
   if(event.button!==0)return;event.preventDefault();event.stopPropagation();
   const drag={view,from:this.from,x:event.clientX,y:event.clientY};this.plugin.bookmarkDrag=drag;row.classList.add('is-dragging');
   const doc=handle.ownerDocument,win=doc.defaultView;
   const preview=doc.createElement('div');preview.className='mc-native-bookmark-drop-preview';preview.hidden=true;preview.setAttribute('aria-hidden','true');doc.body.append(preview);
   let frame=null,lastPoint=null,cached=null;
   const resolveDrop=point=>{
    const bounds=view.scrollDOM.getBoundingClientRect();
    if(point.clientX<bounds.left||point.clientX>bounds.right||point.clientY<bounds.top||point.clientY>bounds.bottom)return null;
    const pos=view.posAtCoords({x:point.clientX,y:point.clientY});if(pos===null)return null;
    const line=view.state.doc.lineAt(pos);
    if(!cached||cached.doc!==view.state.doc||cached.line!==line.number){
     try{cached={doc:view.state.doc,line:line.number,edit:bookmarkEdit(view.state.doc.toString(),line.number-1)};}
     catch(_){cached={doc:view.state.doc,line:line.number,edit:null};}
    }
    if(!cached.edit)return null;
    const coords=view.coordsAtPos(line.from);if(!coords||coords.top<bounds.top||coords.top>bounds.bottom)return null;
    return {edit:cached.edit,coords,bounds};
   };
   const paint=()=>{
    frame=null;const target=lastPoint&&resolveDrop(lastPoint);
    if(!target||Math.hypot(lastPoint.clientX-drag.x,lastPoint.clientY-drag.y)<4){preview.hidden=true;return;}
    const content=view.contentDOM.getBoundingClientRect(),left=Math.max(content.left,target.bounds.left)+2,right=Math.min(content.right,target.bounds.right)-4;
    preview.hidden=false;preview.style.left=`${left}px`;preview.style.top=`${target.coords.top-2}px`;preview.style.width=`${Math.max(0,right-left)}px`;
   };
   const move=event=>{event.preventDefault();lastPoint={clientX:event.clientX,clientY:event.clientY};if(frame===null)frame=win.requestAnimationFrame(paint);};
   const scroll=()=>{if(lastPoint&&frame===null)frame=win.requestAnimationFrame(paint);};
   const finish=event=>{
    win.removeEventListener('mousemove',move,true);win.removeEventListener('mouseup',finish,true);win.removeEventListener('keydown',cancel,true);win.removeEventListener('scroll',scroll,true);
    if(frame!==null)win.cancelAnimationFrame(frame);preview.remove();
    const current=this.plugin.bookmarkDrag;this.plugin.bookmarkDrag=null;row.classList.remove('is-dragging');
    if(!current||event.type!=='mouseup'||Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<4)return;
    event.preventDefault();event.stopPropagation();const target=resolveDrop(event);if(!target)return;
    const text=view.state.doc.toString();if(!bookmarks(text).some(b=>b.from===current.from)){new Notice('The bookmark changed during dragging. Please try again.');return;}
    this.plugin.applyBookmark(view,target.edit);
   };
   const cancel=event=>{if(event.key==='Escape')finish(event);};
   drag.cancel=()=>finish({type:'cancel'});win.addEventListener('scroll',scroll,true);
   win.addEventListener('mousemove',move,true);win.addEventListener('mouseup',finish,true);win.addEventListener('keydown',cancel,true);
  });
  handle.addEventListener('keydown',event=>{if(!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const text=view.state.doc.toString(),current=bookmarks(text).find(b=>b.from===this.from);if(current)this.plugin.applyBookmark(view,bookmarkEdit(text,current.line+(event.key==='ArrowDown'?2:-1)));});
  const line=document.createElement('span');line.className='mc-native-bookmark-divider';row.append(handle,line);noTooltips(row);return row;
 }
 ignoreEvent(){return true;}
}

module.exports={BookmarkWidget};
