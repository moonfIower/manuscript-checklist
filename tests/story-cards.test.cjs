const {test}=require('node:test');const assert=require('node:assert/strict');const {settings,storeSettings,profileFor,noteLink,imagePath,editElement}=require('../src/analyzer');
test('card fields migrate safely and round trip independently by manuscript',()=>{
 const old=settings({elements:[{term:'Cassandra',type:'character',aliases:['Cass'],enabled:false}]});assert.equal(old.elements[0].description,'');assert.equal(old.elements[0].image,'');assert.equal(old.elements[0].noteLink,'');
 const store=storeSettings(null),a=profileFor(store,'A.md'),b=profileFor(store,'B.md');a.elements=old.elements;a.elements[0].description='An archer.\nA loyal friend.';a.elements[0].image='images/Cass.webp';a.elements[0].noteLink='Characters#Cassandra';a.highlight=false;a.categoryCollapsed.character=true;
 const reloaded=storeSettings(JSON.parse(JSON.stringify(store)));assert.deepEqual(reloaded.profiles['A.md'],a);assert.deepEqual(b.elements,[]);assert.equal(b.highlight,true);assert.equal(b.categoryCollapsed.character,false);
 const entry=reloaded.profiles['A.md'].elements[0];assert.equal(editElement(reloaded.profiles['A.md'],entry,'Cass Vale',['Cass']),null);assert.equal(entry.image,'images/Cass.webp');assert.equal(entry.noteLink,'Characters#Cassandra');assert.match(entry.description,/archer/);
});
test('reference links support notes, headings and blocks without allowing remote addresses',()=>{
 for(const value of ['Characters','Characters.md#Cassandra','#Cassandra','Characters#^cass-id'])assert.equal(noteLink(value),value);
 assert.equal(noteLink('[[Characters#Cassandra|Cass]]'),'Characters#Cassandra');assert.equal(noteLink('https://example.com'),'');assert.equal(noteLink('javascript:alert(1)'),'');assert.equal(noteLink('bad\nlink'),'');
});
test('thumbnail paths allow vault images and reject URLs or non-image files',()=>{
 assert.equal(imagePath('![[images/Cass.webp|100]]'),'images/Cass.webp');assert.equal(imagePath('images/Cass.PNG'),'images/Cass.PNG');assert.equal(imagePath('https://example.com/cass.png'),'');assert.equal(imagePath('Characters.md'),'');
});
