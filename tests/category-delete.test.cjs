const {test}=require('node:test');const assert=require('node:assert/strict');
const {deleteCategory,storeSettings,profileFor}=require('../src/analyzer');
test('category deletion removes only its elements and persists, including an empty category list',()=>{
 const store=storeSettings(null),a=profileFor(store,'A.md'),b=profileFor(store,'B.md');
 a.elements=[{term:'Arlo',type:'character',enabled:true},{term:'Forest',type:'setting',enabled:true}];
 assert.equal(deleteCategory(a,'character'),true);assert.deepEqual(a.elements.map(e=>e.term),['Forest']);assert.equal(a.categories.character,undefined);assert.ok(b.types.some(t=>t.id==='character'));
 assert.equal(deleteCategory(a,'missing'),false);
 let reload=profileFor(storeSettings(JSON.parse(JSON.stringify(store))),'A.md');assert.ok(!reload.types.some(t=>t.id==='character'));assert.equal(reload.elements.length,1);
 for(const type of [...a.types])deleteCategory(a,type.id);
 reload=profileFor(storeSettings(JSON.parse(JSON.stringify(store))),'A.md');assert.deepEqual(reload.types,[]);assert.deepEqual(reload.elements,[]);
});
