const {test}=require('node:test');const assert=require('node:assert/strict');const {settings,ranges,normalizeAliases,editElement,storeSettings,profileFor}=require('../src/analyzer');
test('primary name and aliases share category, exact boundaries, case and overlap handling',()=>{
 const c=settings({elements:[{term:'Cassandra',type:'character',aliases:['Cass','Cass of Soria','C+'],enabled:true}]});const text='Cassandra CASS Cass of Soria Cassian C+';
 assert.deepEqual(ranges(text,c).map(r=>[text.slice(r.from,r.to),r.type]),[['Cassandra','character'],['CASS','character'],['Cass of Soria','character'],['C+','character']]);
 c.elements[0].enabled=false;c.categories.character=false;assert.equal(ranges(text,c).length,4);c.highlight=false;assert.equal(ranges(text,c).length,0);
});
test('aliases normalize duplicates and blanks and preserve punctuation',()=>assert.deepEqual(normalizeAliases('Cassandra',[' Cass ','cass','Cassandra','','  ','C+','C+',null]),['Cass','C+']));
test('rename and aliases update only on valid save, preserving entry attributes',()=>{
 const c=settings({elements:[{term:'Cassandra',type:'character',enabled:false},{term:'Arlo',type:'character'}]});const e=c.elements[0];
 assert.ok(editElement(c,e,'  ',['Cass']));assert.equal(e.term,'Cassandra');assert.deepEqual(e.aliases,[]);
 assert.ok(editElement(c,e,'ARLO',['Cass']));assert.equal(e.term,'Cassandra');
 assert.equal(editElement(c,e,' Cassandra Vale ',['Cass','Cassandra']),null);assert.equal(e.term,'Cassandra Vale');assert.deepEqual(e.aliases,['Cass','Cassandra']);assert.equal(e.enabled,false);assert.equal(e.type,'character');
});
test('aliases persist separately for each manuscript and old entries default to none',()=>{
 const store=storeSettings(null),a=profileFor(store,'A.md'),b=profileFor(store,'B.md');a.elements.push({term:'Cassandra',type:'character',enabled:true,aliases:['Cass']});
 const reloaded=storeSettings(JSON.parse(JSON.stringify(store)));assert.deepEqual(reloaded.profiles['A.md'].elements[0].aliases,['Cass']);assert.equal(ranges('Cass',reloaded.profiles['A.md']).length,1);assert.equal(ranges('Cass',b).length,0);
 assert.deepEqual(settings({elements:[{term:'Old',type:'character'}]}).elements[0].aliases,[]);
});

test('alias editor accepts comma separated, newline separated and mixed lists',()=>{const {parseAliases}=require('../src/analyzer');assert.deepEqual(normalizeAliases('Cassandra',parseAliases('Cass, Cassie\nCassandra\r\n Cass, , Lady Cass')),['Cass','Cassie','Lady Cass']);assert.deepEqual(parseAliases(null),[]);});
