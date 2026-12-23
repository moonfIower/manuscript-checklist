"use strict";
const {proseSource}=require('./analyzer');
const WORD=/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
function localDay(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function normalizeDaily(data){return Object.fromEntries(Object.entries(data&&typeof data==='object'?data:{}).filter(([day,n])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isSafeInteger(n)&&n>=0));}
function writingEvent(event){return typeof event==='string'&&/^input(?:\.|$)/.test(event)&&!/^input\.move(?:\.|$)/.test(event);}
function writtenWords(text,insertions){
 if(!insertions.some(r=>r.to>r.from))return 0;
 // Offset-preserving prose masks prevent marker, headings and code from earning words.
 const mask=m=>m.replace(/[^\n\r]/g,' ');
 const source=proseSource(text).replace(/^ {0,3}#{1,6}\s+.*$/gm,mask).replace(/`[^`\n]*`/g,mask)
 .replace(/!\[[^\]]*\]\([^)]*\)|!\[\[[^\]]*\]\]/g,mask)
 .replace(/\]\([^)]*\)/g,m=>']'+mask(m.slice(1)));
 let count=0;const visited=new Set();
 for(const range of insertions){
  if(range.to<=range.from)continue;
  let from=range.from,to=range.to;
  while(from>0&&/[\p{L}\p{N}'’\-_]/u.test(source[from-1]))from--;
  while(to<source.length&&/[\p{L}\p{N}'’\-_]/u.test(source[to]))to++;
  const re=new RegExp(WORD.source,'gu');let match;
  while((match=re.exec(source.slice(from,to)))){
   const start=from+match.index,end=start+match[0].length;if(visited.has(start))continue;visited.add(start);
   // Count a word once when created, not again for every added letter.
   // Editing a word that retains pre-existing letters does not create another word.
   let covered=start;
   for(const r of insertions){if(r.from>covered)break;if(r.to>covered)covered=Math.min(end,r.to);if(covered===end)break;}
   if(covered===end)count++;
  }
 }
 return count;
}
module.exports={localDay,normalizeDaily,writingEvent,writtenWords};
