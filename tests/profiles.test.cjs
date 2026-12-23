const {test}=require('node:test');const assert=require('node:assert/strict');
const {storeSettings,profileFor,renameProfiles,ranges}=require('../src/analyzer');
test('same filename in different folders has separate goal, library, colors, toggles and collapse state',()=>{
 const store=storeSettings(null),a=profileFor(store,'book-one/Novel.md'),b=profileFor(store,'book-two/Novel.md');
 a.goal=120000;a.elements.push({term:'Alex',type:'character',enabled:true});a.types[0].color='#112233';a.categories.setting=false;a.collapsed.chapters=true;
 assert.equal(b.goal,80000);assert.deepEqual(b.elements,[]);assert.equal(b.types[0].color,'#45a86b');assert.equal(b.categories.setting,true);assert.equal(b.collapsed.chapters,false);
 assert.equal(ranges('Alex',a).length,1);assert.equal(ranges('Alex',b).length,0);
 const reload=storeSettings(JSON.parse(JSON.stringify(store)));assert.equal(profileFor(reload,'book-one/Novel.md').goal,120000);assert.equal(profileFor(reload,'book-two/Novel.md').elements.length,0);
});
test('legacy library migrates only into its selected manuscript',()=>{
 const legacy={goal:90000,elements:[{term:'Alex',type:'character',enabled:false}]};const store=storeSettings(legacy,'Novels/Manuscript.md');
 assert.equal(profileFor(store,'Novels/Manuscript.md').goal,90000);assert.equal(profileFor(store,'Novels/Manuscript.md').elements[0].enabled,false);assert.equal(profileFor(store,'Other.md').elements.length,0);
 assert.equal(storeSettings({...legacy,pinnedPath:'Pinned.md'},'Other.md').profiles['Pinned.md'].goal,90000);
});
test('unknown legacy owner is retained for explicit assignment, never assigned to random notes',()=>{
 const store=storeSettings({goal:95000,elements:[{term:'Alex',type:'character'}]});assert.equal(store.pendingLegacy.goal,95000);assert.equal(profileFor(store,'Research.md').elements.length,0);assert.equal(storeSettings(JSON.parse(JSON.stringify(store))).pendingLegacy.elements.length,1);
});
test('note rename and folder move preserve profiles and pin without touching another manuscript',()=>{
 const store=storeSettings(null);profileFor(store,'Folder/A.md').goal=100000;profileFor(store,'Other/A.md').goal=70000;store.pinnedPath='Folder/A.md';
 renameProfiles(store,'Folder/A.md','Folder/B.md');assert.equal(store.profiles['Folder/B.md'].goal,100000);assert.equal(store.pinnedPath,'Folder/B.md');assert.equal(store.profiles['Folder/A.md'],undefined);
 renameProfiles(store,'Folder','Books');assert.equal(store.profiles['Books/B.md'].goal,100000);assert.equal(store.pinnedPath,'Books/B.md');assert.equal(store.profiles['Other/A.md'].goal,70000);
});


test('history-only generated profiles are preserved but not assigned and false assignment flags stay false',()=>{const {storeSettings}=require('../src/analyzer');let store=storeSettings({schemaVersion:2,profiles:{'Other.md':{dailyWords:{'2026-10-31':100}}}});assert.equal(store.assigned['Other.md'],undefined);assert.equal(store.profiles['Other.md'].dailyWords['2026-10-31'],100);store=storeSettings({schemaVersion:2,assignmentVersion:1,assigned:{'Other.md':false,'Novel.md':true},profiles:{'Other.md':{},'Novel.md':{}}});assert.equal(store.assigned['Other.md'],undefined);assert.equal(store.assigned['Novel.md'],true);});
