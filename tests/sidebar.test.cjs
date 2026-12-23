const {test}=require('node:test'),assert=require('node:assert/strict');
const {ChecklistSidebarRouter,getChecklistRouter}=require('../src/sidebar');
test('held manuscript stays visible across unassigned and copywriter reference notes; release restores routing',async()=>{
 class MarkdownView{};const editor=new MarkdownView();editor.file={path:'Novel.md',extension:'md'};editor.leaf={};
 let held='Novel.md',detached=0,revealed=0;const leaves=[];
 const leaf={view:{getViewType:()=> 'manuscript'},detach(){detached++;leaves.splice(leaves.indexOf(this),1)},async setViewState({type}){this.view={getViewType:()=>type}}};leaves.push(leaf);
 const app={workspace:{on:()=>({}),getActiveViewOfType:()=>editor,getLeavesOfType:type=>leaves.filter(l=>l.view.getViewType()===type),getRightLeaf:()=>leaf,revealLeaf:async()=>{revealed++},setActiveLeaf:()=>{}}};
 const router=new ChecklistSidebarRouter(app,MarkdownView);
 router.register({id:'manuscript',viewType:'manuscript',getPins:()=>({'Novel.md':1}),getHeldPath:()=>held,persist:async()=>{}});
 router.register({id:'copywriter',viewType:'copywriter',getPins:()=>({'Article.md':1}),persist:async()=>{}});
 await router.routeActive();editor.file.path='Characters.md';await router.routeActive();assert.equal(detached,0);assert.equal(leaf.view.getViewType(),'manuscript');
 editor.file.path='Article.md';await router.routeActive();assert.equal(leaf.view.getViewType(),'manuscript');assert.equal(router.owner('Article.md').id,'copywriter');
 held='';await router.routeActive(true);assert.equal(leaf.view.getViewType(),'copywriter');
 editor.file.path='Ordinary.md';await router.routeActive();assert.equal(detached,1);assert.ok(revealed>=3);
});
test('shared router from an older companion upgrades without losing registered plugins',()=>{
 const key=Symbol.for('kimber.checklist-sidebar-router.v1'),entries=new Map([['companion',{}]]),app={[key]:{behaviorVersion:2,entries,refs:[],pending:Promise.resolve()}};
 const router=getChecklistRouter(app,class{});assert.equal(router.entries,entries);assert.equal(router.behaviorVersion,3);assert.ok(router instanceof ChecklistSidebarRouter);
});
