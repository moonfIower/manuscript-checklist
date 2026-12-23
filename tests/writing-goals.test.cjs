const {test}=require('node:test'),assert=require('node:assert/strict');
const {normalizeWritingGoals,periodBounds,writingGoalStats,effectiveWritingGoals}=require('../src/goals');
const {storeSettings}=require('../src/analyzer'),{initializeManuscriptReferences}=require('../src/reference');
const date=value=>new Date(value+'T12:00:00');
test('each word goal and writing-day mode is optional with safe input normalization',()=>{
 const goals=normalizeWritingGoals();assert.deepEqual(goals.words,{daily:0,weekly:0,monthly:0,yearly:0});assert.equal(goals.days.mode,'off');const bad=normalizeWritingGoals({words:{daily:-1,weekly:NaN,monthly:3.5,yearly:100},days:{mode:'unknown',selected:[0,0,3,7,-1,'1'],target:9}});assert.deepEqual(bad.words,{daily:0,weekly:0,monthly:0,yearly:100});assert.deepEqual(bad.days.selected,[0,3]);assert.equal(bad.days.target,4);assert.deepEqual(writingGoalStats({},goals,date('2026-12-19')).words,[]);
});
test('periods are local calendar day/week/month/year and weeks start Monday across year boundaries',()=>{
 const now=date('2027-01-03');assert.deepEqual(periodBounds('weekly',now),{start:'2026-12-28',end:'2027-01-04'});assert.deepEqual(periodBounds('daily',now),{start:'2027-01-03',end:'2027-01-04'});assert.deepEqual(periodBounds('monthly',now),{start:'2027-01-01',end:'2027-02-01'});assert.deepEqual(periodBounds('yearly',now),{start:'2027-01-01',end:'2028-01-01'});assert.deepEqual(periodBounds('monthly',date('2028-02-29')),{start:'2028-02-01',end:'2028-03-01'});assert.deepEqual(periodBounds('weekly',date('2026-03-08')),{start:'2026-03-02',end:'2026-03-09'});
});
test('simultaneous word goals sum positive writing history, exclude future/invalid dates and cap only bar width',()=>{
 const goals=normalizeWritingGoals({words:{daily:100,weekly:500,monthly:1000,yearly:2000}}),history={'2026-11-01':300,'2026-12-01':200,'2026-12-14':300,'2026-12-19':150,'2026-12-20':999,'2026-02-30':888},before=JSON.stringify(history),stats=writingGoalStats(history,goals,date('2026-12-19'));assert.deepEqual(stats.words.map(g=>g.written),[150,450,650,950]);assert.equal(stats.words[0].percent,150);assert.equal(stats.words[0].fill,100);assert.equal(stats.words[0].complete,true);assert.equal(stats.words[1].percent,90);assert.equal(JSON.stringify(history),before);
});
test('selected weekdays set a target that writing on any days can satisfy',()=>{
 const config={days:{mode:'fixed',selected:[0,1,3]}},history={'2026-12-14':10,'2026-12-16':20,'2026-12-17':1},stats=writingGoalStats(history,config,date('2026-12-19'));assert.deepEqual(stats.days.items.map(d=>d.label),['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);assert.equal(stats.days.goal,3);assert.equal(stats.days.completed,3);assert.equal(stats.days.count,3);assert.equal(stats.days.items[2].complete,true);assert.equal(stats.days.items[2].planned,false);assert.equal(stats.days.items[5].today,true);assert.equal(stats.days.complete,true);
});
test('flexible days count each writing day once and reset on Monday without deleting history',()=>{
 const history={'2026-12-14':1,'2026-12-16':1000,'2026-12-19':5,'2026-12-20':10},config={days:{mode:'flexible',target:4}},sunday=writingGoalStats(history,config,date('2026-12-20')),monday=writingGoalStats(history,config,date('2026-12-21'));assert.equal(sunday.days.completed,4);assert.equal(sunday.days.complete,true);assert.equal(monday.days.completed,0);assert.equal(monday.days.items[0].key,'2026-12-21');assert.equal(Object.keys(history).length,4);
});
test('main settings supply all writing goals while older overrides are preserved without taking effect',()=>{
 const saved={schemaVersion:2,referenceVersion:2,writingGoals:{words:{daily:500,weekly:3000},days:{mode:'flexible',target:4}},profiles:{'A.md':{},'B.md':{writingGoals:{words:{monthly:10000},days:{mode:'fixed',selected:[1,3]}}}}},store=initializeManuscriptReferences(storeSettings(saved),saved);assert.equal(effectiveWritingGoals(store,store.profiles['A.md']).words.daily,500);assert.equal(effectiveWritingGoals(store,store.profiles['B.md']).words.daily,500);assert.equal(effectiveWritingGoals(store,store.profiles['B.md']).words.monthly,0);store.writingGoals.words.daily=750;assert.equal(effectiveWritingGoals(store,store.profiles['A.md']).words.daily,750);assert.equal(store.profiles['B.md'].writingGoals.words.monthly,10000);const data=JSON.parse(JSON.stringify(store)),round=initializeManuscriptReferences(storeSettings(data),data);assert.deepEqual(round.writingGoals,store.writingGoals);assert.deepEqual(round.profiles['B.md'].writingGoals,store.profiles['B.md'].writingGoals);assert.equal(round.profiles['A.md'].writingGoals,null);
});

test('chapter benchmark Properties override defaults, including explicit zero, and reject invalid values',()=>{
 const {benchmarkGoal}=require('../src/goals');for(const value of [undefined,null,'',false,-1,1.5,'oops',{},Infinity])assert.equal(benchmarkGoal(value,40),40);assert.equal(benchmarkGoal('2,000',40),2000);assert.equal(benchmarkGoal(0,40),0);assert.equal(benchmarkGoal('0',40),0);
});
test('note Properties override activity goals independently with blank inheritance and explicit off',()=>{
 const store={writingGoals:{words:{daily:100,weekly:500},days:{mode:'flexible',target:4}}},meta={daily_word_goal:0,weekly_word_goal:'1,000',monthly_word_goal:null,yearly_word_goal:-1,writing_days:['Monday','Wed','Thursday']},goals=effectiveWritingGoals(store,{},meta);assert.deepEqual(goals.words,{daily:0,weekly:1000,monthly:0,yearly:0});assert.equal(goals.days.mode,'fixed');assert.deepEqual(goals.days.selected,[0,2,3]);assert.equal(writingGoalStats({},goals).days.goal,3);const custom=effectiveWritingGoals(store,{}, {...meta,writing_days_per_week:2});assert.equal(writingGoalStats({},custom).days.goal,2);assert.equal(writingGoalStats({},custom).days.items[0].planned,true);assert.equal(effectiveWritingGoals(store,{}, {writing_days_per_week:0}).days.mode,'off');assert.equal(effectiveWritingGoals(store,{}, {writing_days_per_week:9,writing_days:['invalid']}).days.target,4);assert.equal(store.writingGoals.words.daily,100);
});
test('manuscript template includes all goal properties and respects chapter heading level',()=>{
 const {manuscriptTemplate}=require('../src/goals'),text=manuscriptTemplate({defaultWordGoal:80000,chapterHeadingLevel:3});for(const key of ['word_count','word_goal','chapter_goal','chapter_word_goal','daily_word_goal','weekly_word_goal','monthly_word_goal','yearly_word_goal','writing_days','writing_days_per_week'])assert.match(text,new RegExp('^'+key+':','m'));assert.match(text,/word_goal: 80000/);assert.match(text,/### Chapter 1/);
});

test('fresh goal defaults are 100 daily and 500 weekly while explicit saved zero values stay disabled',()=>{
 const fresh=initializeManuscriptReferences(storeSettings(),{});assert.deepEqual(fresh.writingGoals.words,{daily:100,weekly:500,monthly:0,yearly:0});const saved={writingGoals:{words:{daily:0,weekly:0,monthly:2000,yearly:0}}},store=initializeManuscriptReferences(storeSettings(saved),saved);assert.deepEqual(store.writingGoals.words,saved.writingGoals.words);
});
