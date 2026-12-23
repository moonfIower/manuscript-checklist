const {test}=require('node:test'),assert=require('node:assert/strict');
const {mentionCounts,settings,storeSettings,renameProfiles}=require('../src/analyzer');
test('mentions include aliases, ignore case and partial words, and count with highlighting off',()=>{
 const profile=settings({highlight:false,elements:[{term:'Cassandra',aliases:['Cass','Cass Vale'],type:'character',enabled:false},{term:'Void',type:'vocabulary'}]});
 assert.deepEqual(mentionCounts('Cassandra met CASS. Cass Vale left. Cassette is not Cass. The Void voided it.',profile.elements),[4,1]);
});
test('mentions exclude metadata, comments and fenced code and remain independent per element',()=>{
 const text='---\nname: Cass\n---\n## Chapter\nCass met Cass.\n<!-- Cass -->\n%% Cass %%\n```\nCass\n```\n';
 const entries=[{term:'Cassandra',aliases:['Cass'],type:'character'},{term:'Cass',type:'setting'},{term:'Absent',type:'character'}];
 assert.deepEqual(mentionCounts(text,entries),[2,2,0]);assert.deepEqual(mentionCounts('Cass',[]),[]);
});
test('held manuscript and description size survive reload and folder rename',()=>{
 const store=storeSettings({schemaVersion:2,assignmentVersion:1,assigned:{'Novel/Draft.md':true},keepOpenPath:'Novel/Draft.md',profiles:{'Novel/Draft.md':{elements:[{term:'Cass',type:'character',descriptionHeight:180}]}}});
 assert.equal(store.profiles['Novel/Draft.md'].elements[0].descriptionHeight,180);
 renameProfiles(store,'Novel','Books/Novel');const restored=storeSettings(JSON.parse(JSON.stringify(store)));
 assert.equal(restored.keepOpenPath,'Books/Novel/Draft.md');assert.equal(restored.profiles[restored.keepOpenPath].elements[0].descriptionHeight,180);
 assert.equal(settings({elements:[{term:'Cass',type:'character',descriptionHeight:-100}]}).elements[0].descriptionHeight,64);
});
test('large manuscripts retain every repeated match and longest-alias precedence',()=>{const {ranges}=require('../src/analyzer'),text=('Alex Morgan walked toward the old gate. ').repeat(17000),found=ranges(text,{highlight:true,elements:[{term:'Alex',type:'short',aliases:[]},{term:'Alex Morgan',type:'full',aliases:[]}]});assert.equal(found.length,17000);assert.ok(found.every(r=>r.type==='full'));assert.equal(found.at(-1).to,text.lastIndexOf('Alex Morgan')+11);});
