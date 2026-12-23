const {test}=require('node:test'),assert=require('node:assert/strict');const {wordGoal,WordCountSync}=require('../src/support');
test('word_goal accepts a number or explicit range with safe default fallback',()=>{assert.deepEqual(wordGoal(1500,[1000,2500,100]),[1000,1500,100]);assert.deepEqual(wordGoal('1,200–1,600',[1000,2500,100]),[1200,1600,100]);assert.deepEqual(wordGoal([70000,90000],[70000,100000,5000]),[70000,90000,5000]);for(const bad of [-1,0,'hello','20–10',NaN])assert.deepEqual(wordGoal(bad,[5,10,2]),[5,10,2]);});
test('word_count writer updates only its property, avoids loops, excludes dirty/unassigned notes',async()=>{let text='Saved writing.',eligible=true,open=text,writes=0;const fm={status:'draft',word_goal:10};const file={path:'Draft.md',extension:'md'},app={vault:{cachedRead:async()=>text},fileManager:{processFrontMatter:async(_f,cb)=>{writes++;cb(fm);text='---\nword_count: '+fm.word_count+'\n---\nSaved writing.';open=text;}}};const sync=new WordCountSync(app,{eligible:()=>eligible,openText:()=>open,count:()=>2,parseYaml:()=>({...fm})});await sync.flush(file);assert.equal(fm.word_count,2);assert.equal(fm.status,'draft');assert.equal(fm.word_goal,10);await sync.flush(file);assert.equal(writes,1);open='Unsaved changed writing.';await sync.flush(file);assert.equal(writes,1);eligible=false;await sync.flush(file);assert.equal(writes,1);sync.stop();});

test('word_goal defaults, migration, overrides and unchanged counts are safe',async()=>{
 const file={path:'Draft.md',extension:'md'};let fm={word_count:2,content_type:'article',status:'draft'},writes=0;
 const text='---\nplaceholder: true\n---\nTwo words';
 const app={vault:{cachedRead:async()=>text},fileManager:{processFrontMatter:async(f,cb)=>{writes++;cb(fm)}}};
 const sync=new WordCountSync(app,{eligible:()=>true,openText:()=>text,count:()=>2,parseYaml:()=>({...fm}),defaultGoal:meta=>meta.content_type==='webpage'?900:2500});
 await sync.flush(file);assert.equal(fm.word_goal,2500);assert.equal(fm.status,'draft');await sync.flush(file);assert.equal(writes,1);
 fm.word_goal=1700;await sync.flush(file);assert.equal(fm.word_goal,1700);assert.equal(writes,1);
 delete fm.word_goal;fm.word_count_goal='1200-1600';await sync.flush(file);assert.equal(fm.word_goal,1600);assert.equal(Object.hasOwn(fm,'word_count_goal'),false);
 fm.word_goal=900;fm.word_count_goal=1200;await sync.flush(file);assert.equal(fm.word_goal,900);assert.equal(Object.hasOwn(fm,'word_count_goal'),false);
 delete fm.word_goal;fm.content_type='webpage';await sync.flush(file);assert.equal(fm.word_goal,900);sync.stop();
});

test('numeric goals normalize ranges and numeric text; numeric benchmarks retain the minimum',()=>{
 const {numericWordGoal}=require('../src/support');assert.equal(numericWordGoal('1000-2500',900),2500);assert.equal(numericWordGoal('100000',900),100000);assert.equal(numericWordGoal(1700,2500),1700);assert.equal(numericWordGoal(undefined,900),900);assert.deepEqual(wordGoal(900,[500,900,50]),[500,900,50]);assert.deepEqual(wordGoal(300,[500,900,50]),[300,300,50]);
});
