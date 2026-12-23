const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {settings,storeSettings,mentionCounts,registerAvailableIcons,neutralIcon}=require('../src/analyzer');
const {parseReference,readFields,headings,initializeReferences,effectiveProfile,buildReferenceSheet,appendReferenceEntry,renameReferences,reorderReferenceCard}=require('../src/reference');
const template=fs.readFileSync(require.resolve('../reference-template.md'),'utf8');
const note='# Characters\n\n## Cassandra\n![[images/Cass.png|100]]\n**Aliases:** Cass, Cassandra Vale\n**Description:** Red hair and green eyes.\nA patient hunter.\n\n### Background\nMore details.\n**Description:** This must not replace her description.\n\n## Arlo\n**Aliases:** Arlo Vale\n**Description:** Loyal.\n\n# Settings\n\n## Keep\n**Aliases:** The Keep\n**Description:** A fortress.\n';
test('exact supplied template yields no placeholder cards',()=>{for(const section of ['Characters','Settings','World Building'])assert.deepEqual(parseReference(template,'Ref.md','type',section),{elements:[],error:''});});
test('note category creates named cards, image, aliases, description and precise heading reference',()=>{
 const parsed=parseReference(note,'Ref.md','character','Characters');assert.equal(parsed.error,'');assert.equal(parsed.elements.length,2);
 const cass=parsed.elements[0];assert.equal(cass.term,'Cassandra');assert.deepEqual(cass.aliases,['Cass','Cassandra Vale']);assert.equal(cass.image,'images/Cass.png');assert.equal(cass.description,'Red hair and green eyes.\nA patient hunter.');assert.equal(cass.noteLink,'Ref.md#Cassandra');assert.equal(cass.sourceLine,2);assert.equal(parsed.elements[1].image,'');assert.deepEqual(mentionCounts('Cass met Arlo.',parsed.elements),[1,1]);
 assert.equal(parseReference(note,'Ref.md','setting','Settings').elements[0].term,'Keep');
});
test('dedicated notes support bare H2 entries and H1 title with H2 entries',()=>{
 const text=note.slice(note.indexOf('## Cassandra'),note.indexOf('# Settings'));assert.equal(parseReference(text,'Ref.md','character').elements.length,2);
 assert.equal(parseReference('# Characters\n'+text,'Ref.md','character').elements.length,2);
});
test('metadata, comments, code and nested details cannot generate cards or overwrite fields',()=>{
 const text='---\r\ntitle: # nope\r\n---\r\n# Characters\r\n```\r\n## Fake\r\n```\r\n<!--\r\n## Hidden\r\n-->\r\n## Actual\r\n**Aliases:** Act\r\n**Description:** Real\r\n';assert.deepEqual(parseReference(text,'Ref.md','character','Characters').elements.map(e=>e.term),['Actual']);
 assert.match(parseReference(note,'Ref.md','character','Missing').error,/not found/);assert.match(parseReference('# Characters\n## A\n# Characters\n## B','Ref.md','character','Characters').error,/more than once/);
 assert.match(parseReference('# Characters\n## A\n## A','Ref.md','character','Characters').error,/Duplicate/);
});
test('markdown image embeds and fallback paragraphs work; remote images are not loaded',()=>{
 const fields=readFields('![Portrait](<images/Cass%20Vale.webp>)\n\nA **loyal** friend.\n\nMore details.');assert.equal(fields.image,'images/Cass Vale.webp');assert.equal(fields.description,'A loyal friend.');
 assert.equal(readFields('![](https://example.test/photo.png)\n**Description:** Local only.').image,'');
});
test('global styles merge old category sets, preserve custom types and register app icons',()=>{
 const saved={schemaVersion:2,profiles:{'One.md':{types:[{id:'character',name:'Characters',icon:'user',color:'#123456'}]},'Two.md':{types:[{id:'custom-female',name:'Female Characters',icon:'user',color:'#654321'}]}}};const store=initializeReferences(storeSettings(saved),saved);
 assert.deepEqual(store.storyTypes.map(t=>t.name),['Characters','Female Characters']);assert.equal(store.profiles['One.md'].types[0].color,'#123456');registerAvailableIcons(['lucide-globe-2','tree-deciduous']);assert.equal(neutralIcon('tree-deciduous'),'tree-deciduous');assert.equal(settings({types:[{id:'world',name:'World',icon:'lucide-globe-2'}]}).types[0].icon,'lucide-globe-2');
});
test('two manuscripts keep independent connections, legacy archives, card order and category overrides',()=>{
 const saved={schemaVersion:2,profiles:{'One.md':{elements:[{term:'Old',type:'character'}]},'Two.md':{elements:[{term:'Other',type:'character'}]}}},store=initializeReferences(storeSettings(saved),saved),raw=store.profiles['One.md'];raw.references.character={path:'Ref.md',section:'Characters'};
 const cache=new Map([['character',parseReference(note,'Ref.md','character','Characters')]]),a=effectiveProfile(store,raw,cache),b=effectiveProfile(store,store.profiles['Two.md'],new Map());
 assert.deepEqual(a.elements.map(e=>e.term),['Cassandra','Arlo']);assert.equal(b.elements[0].term,'Other');assert.equal(raw.elements[0].term,'Old');
 const cass=a.elements[0],arlo=a.elements[1];reorderReferenceCard(a,arlo,cass);assert.equal(a.elements[0].term,'Arlo');reorderReferenceCard(a,cass,null,'setting');assert.equal(a.elements.find(e=>e.term==='Cassandra').type,'setting');assert.equal(raw.elements.length,1);
 store.storyTypes[0].color='#abcdef';assert.equal(a.types[0].color,'#abcdef');assert.equal(b.types[0].color,'#abcdef');
 const round=initializeReferences(storeSettings(JSON.parse(JSON.stringify(store))),store);assert.deepEqual(round.profiles['One.md'].references,raw.references);assert.deepEqual(round.profiles['One.md'].cardOrder,raw.cardOrder);
 renameReferences(store,'Ref.md','Moved.md');assert.equal(raw.references.character.path,'Moved.md');assert.ok(raw.cardOrder.some(key=>key.includes('Moved.md')));
});
test('reference sheet exports cards into supplied template and appends custom categories without changing input',()=>{
 const types=settings().types.concat({id:'female',name:'Female Characters',icon:'user',color:'#123456'}),elements=[{term:'Cassandra',aliases:['Cass'],type:'character',description:'Loyal.\nMore notes.',image:'images/Cass.png',noteLink:'Details#Cass'},{term:'Bea',aliases:[],type:'female',description:'A hunter.'}];const before=JSON.stringify(elements),sheet=buildReferenceSheet(template,types,elements);
 const cass=parseReference(sheet.text,'New.md','character','Characters').elements[0];assert.equal(cass.term,'Cassandra');assert.equal(cass.description,'Loyal.\nMore notes.');assert.equal(cass.image,'images/Cass.png');assert.equal(sheet.sections.female,'Female Characters');assert.equal(sheet.sections.vocabulary,'World Building');assert.match(sheet.text,/Additional reference: \[\[Details#Cass\]\]/);assert.equal(JSON.stringify(elements),before);
});
test('adding entry preserves unrelated note sections and rejects duplicate or missing destinations',()=>{
 const updated=appendReferenceEntry(note,'Characters','Bea');assert.equal(parseReference(updated,'Ref.md','character','Characters').elements.length,3);assert.equal(parseReference(updated,'Ref.md','setting','Settings').elements[0].description,'A fortress.');assert.throws(()=>appendReferenceEntry(note,'Characters','Cassandra'),/already exists/);assert.throws(()=>appendReferenceEntry(note,'Missing','Bea'),/not found/);
});
