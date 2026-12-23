const {test}=require('node:test');const assert=require('node:assert/strict');
const {settings,analyze,ranges}=require('../src/analyzer');
test('default and validated goals',()=>{assert.equal(settings(null).goal,80000);for(const goal of [undefined,0,-1,'invalid',Infinity,2.5])assert.equal(settings({goal}).goal,80000);assert.equal(settings({goal:90000}).goal,90000);});
test('H2 boundaries and introduction reconcile with total',()=>{const r=analyze('Opening words\n## One\nA brave hero.\n### Scene\nMore prose\n## Two\nLast words');assert.deepEqual(r.chapters.map(c=>[c.title,c.words,c.line]),[['Before first chapter',2,0],['One',5,1],['Two',2,5]]);assert.equal(r.total,9);});
test('metadata, fenced headings and comments are excluded',()=>{const r=analyze('---\ntitle: hidden\n---\n## Real\nOne two\n```md\n## Fake\nthree four\n```\n%% hidden %%\n<!-- secret -->');assert.equal(r.total,2);assert.equal(r.chapters.length,1);});
test('longer fences are not closed by shorter ones',()=>assert.equal(analyze('````\n```\n## fake\nwords\n````\nreal').total,1));
test('links use visible labels; code and images do not count',()=>assert.equal(analyze('[[Place|Silver Wood]] [bright moon](https://example.com) `skip this` ![hidden](image.png) don’t half-elf').total,6));
test('empty chapter rows and final chapter survive',()=>assert.deepEqual(analyze('## First\n## Second\nend').chapters.map(c=>c.words),[0,1]));
test('Unicode words and no H2',()=>{assert.equal(analyze('Éowyn’s café dragon-born 42').total,4);assert.equal(analyze('').total,0);});
const config=()=>settings({elements:[{term:'Ann',type:'character'},{term:'Ann Arbor',type:'setting'},{term:'a+b',type:'vocabulary'}]});
test('literal phrases, boundaries, case and overlap',()=>{const text='ANN ARBOR Ann Anna a+b';const r=ranges(text,config());assert.deepEqual(r.map(x=>[text.slice(x.from,x.to),x.type]),[['ANN ARBOR','setting'],['Ann','character'],['a+b','vocabulary']]);});
test('one master switch controls all entries despite legacy category/item flags',()=>{const c=config();c.categories.character=false;c.elements[1].enabled=false;assert.equal(ranges('Ann Ann Arbor',c).length,2);c.highlight=false;assert.deepEqual(ranges('Ann Ann Arbor',c),[]);});
test('excluded blocks retain highlight offsets',()=>{const text='---\nname: Ann\n---\n```\nAnn\n```\nAnn';assert.deepEqual(ranges(text,config()).map(r=>r.from),[text.lastIndexOf('Ann')]);});

test('progress colors change at each threshold and stay complete above goal',()=>{
 const {progressColor}=require('../src/analyzer');
 assert.deepEqual([0,24.99,25,49.99,50,74.99,75,99.99,100,120].map(progressColor),['#b78181','#b78181','#c39977','#c39977','#c3b578','#c3b578','#a6b894','#a6b894','#6c9275','#6c9275']);
});
test('old library migrates without losing entries or toggles',()=>{
 const c=settings({elements:[{term:'Mira',type:'character',enabled:false}],categories:{setting:false}});
 assert.equal(c.types.length,3);assert.equal(c.elements[0].term,'Mira');assert.equal(c.elements[0].enabled,false);assert.equal(c.categories.setting,false);assert.equal(c.types[0].color,'#45a86b');
});
test('custom categories, colors, collapse and matches survive save/reload',()=>{
 const c=settings({types:[{id:'creature',name:'Creatures',icon:'🐉',color:'#123abc'}],elements:[{term:'wyrm',type:'creature'}],collapsed:{chapters:true,story:false}});
 const restored=settings(JSON.parse(JSON.stringify(c)));assert.deepEqual(restored,c);assert.equal(ranges('A wyrm appears',restored)[0].type,'creature');
 const {colorStyle}=require('../src/analyzer');assert.equal(colorStyle(c.types[0].color),'background-color:#123abc40');
});
test('invalid and duplicate category definitions are normalized',()=>{
 const c=settings({types:[{id:'one',name:'One',color:'red;bad:style'},{id:'one',name:'Duplicate'},{id:'unsafe id',name:'Bad'}]});assert.equal(c.types.length,1);assert.equal(c.types[0].color,'#488bd6');assert.equal(settings({types:[{}]}).types.length,3);
});

test('emoji icons migrate to neutral line icons and master highlight setting persists',()=>{
 const {neutralIcon}=require('../src/analyzer');const c=settings({highlight:false,types:[{id:'person',name:'People',icon:'👤',color:'#abcdef'}]});assert.equal(c.highlight,false);assert.equal(c.types[0].icon,'user');assert.equal(neutralIcon('📍'),'map-pin');assert.equal(neutralIcon('book-open'),'book-open');assert.equal(neutralIcon('unknown'),'tag');
});

test('chapter badge counts only H2 headings, excluding preamble and fenced code',()=>{
 assert.equal(analyze('Preamble words\n## One\nText\n## Two\n### Scene\n```\n## fake\n```').chapterCount,2);
 assert.equal(analyze('Unchaptered prose').chapterCount,0);assert.equal(analyze('## Empty\n## Also empty').chapterCount,2);
});
