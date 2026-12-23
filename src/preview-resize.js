'use strict';
function preliminaryResize(card,preview,process,path,section,plugin){
 process.previewHeights??={};const key=JSON.stringify([path,section.key]),saved=process.previewHeights[key];
 const resize=value=>{const height=Math.max(64,Math.min(1200,value));preview.style.maxHeight='1200px';preview.style.height=height+'px';process.previewHeights[key]=height;};
 if(Number.isFinite(saved))resize(saved);
 const footer=card.createDiv({cls:'mc-preliminary-card-footer'}),grip=footer.createEl('button',{type:'button',cls:'mc-description-resize mc-preliminary-resize',attr:{type:'button','aria-label':'Resize '+section.title+' preview'}});grip.createSpan({cls:'mc-resize-lines',attr:{'aria-hidden':'true'}});
 grip.onclick=event=>{event?.preventDefault();event?.stopPropagation();};
 grip.addEventListener('keydown',event=>{if(!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();event.stopPropagation();resize(preview.getBoundingClientRect().height+(event.key==='ArrowDown'?16:-16));plugin.persistSoon();});
 grip.addEventListener('mousedown',event=>{
  if(event.button!==0)return;event.preventDefault();event.stopPropagation();plugin.cardDragCancel?.();grip.focus({preventScroll:true});
  const win=grip.ownerDocument.defaultView,startY=event.clientY,startHeight=preview.getBoundingClientRect().height,oldHeight=preview.style.height,oldMax=preview.style.maxHeight,oldSaved=process.previewHeights[key];let finished=false;
  const move=event=>{event.preventDefault();resize(startHeight+event.clientY-startY);};
  const finish=event=>{if(finished)return;finished=true;win.removeEventListener('mousemove',move,true);win.removeEventListener('mouseup',finish,true);win.removeEventListener('keydown',cancel,true);win.removeEventListener('blur',finish,true);plugin.cardDragCancel=null;if(event.type==='cancel'||event.type==='keydown'){preview.style.height=oldHeight||'';preview.style.maxHeight=oldMax||'';if(oldSaved===undefined)delete process.previewHeights[key];else process.previewHeights[key]=oldSaved;}plugin.persist();};
  const cancel=event=>{if(event.key==='Escape')finish(event);};plugin.cardDragCancel=()=>finish({type:'cancel'});win.addEventListener('mousemove',move,true);win.addEventListener('mouseup',finish,true);win.addEventListener('keydown',cancel,true);win.addEventListener('blur',finish,true);
 });
 return grip;
}
module.exports={preliminaryResize};
