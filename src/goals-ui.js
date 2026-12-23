'use strict';
const {Setting,setIcon}=require('obsidian');
const {DAYS,PERIODS,normalizeWritingGoals,writingGoalStats,effectiveWritingGoals}=require('./goals');
function writingGoalSettings(el,value,onChange){
 const goals=normalizeWritingGoals(value);
 for(const [period,label]of PERIODS){new Setting(el).setName(({daily:'Daily',weekly:'Weekly',monthly:'Monthly',yearly:'Yearly'})[period]+' word goal').setDesc(`Default writing goal, set to 0 to turn off. Override with an individual note’s ${period}_word_goal property.`).addText(t=>{t.inputEl.type='number';t.inputEl.min='0';t.inputEl.step='1';t.setValue(String(goals.words[period])).onChange(value=>{const number=Number(value);if(!value.trim()||!Number.isSafeInteger(number)||number<0){t.inputEl.setAttribute('aria-invalid','true');return;}t.inputEl.removeAttribute('aria-invalid');goals.words[period]=number;onChange(goals);});});}
 const modeRow=new Setting(el).setName('Writing days').setDesc('Override with an individual note’s writing_days property for suggested weekdays, or writing_days_per_week property for a weekly day target.');modeRow.settingEl.addClass('mc-writing-days-setting');
 const details=el.createDiv({cls:'mc-writing-day-options'});
 const render=()=>{details.empty();if(goals.days.mode==='fixed'){const row=details.createDiv({cls:'mc-writing-day-picker'});for(const [index,[label,name]]of DAYS.entries()){const button=row.createEl('button',{type:'button',text:label,cls:'mc-writing-day',attr:{type:'button','aria-label':name,'aria-pressed':String(goals.days.selected.includes(index))}});button.onclick=()=>{if(goals.days.selected.includes(index))goals.days.selected=goals.days.selected.filter(day=>day!==index);else goals.days.selected.push(index);goals.days.selected.sort((a,b)=>a-b);button.setAttribute('aria-pressed',String(goals.days.selected.includes(index)));onChange(goals);};}}
 else if(goals.days.mode==='flexible'){const input=details.createEl('input',{type:'number',attr:{'aria-label':'Days per week',min:'1',max:'7',step:'1'}});input.value=String(goals.days.target);input.addEventListener('input',()=>{const n=Number(input.value);if(!input.value.trim()||!Number.isInteger(n)||n<1||n>7){input.setAttribute('aria-invalid','true');return;}input.removeAttribute('aria-invalid');goals.days.target=n;onChange(goals);});}};
 modeRow.addDropdown(d=>d.addOption('off','Off').addOption('fixed','Selected weekdays').addOption('flexible','Days per week').setValue(goals.days.mode).onChange(value=>{goals.days.mode=value;onChange(goals);render();}));
 modeRow.controlEl.appendChild(details);render();
}
function writingGoalsSection(parent,store,profile,onEdit,manuscript={},date=new Date()){
 const stats=writingGoalStats(profile.dailyWords,effectiveWritingGoals(store,profile,manuscript.meta),date),section=parent.createDiv({cls:'mc-writing-goals'}),header=section.createDiv({cls:'mc-writing-goals-heading'});header.createEl('h3',{text:'Writing goals'});const edit=header.createEl('button',{attr:{type:'button'},type:'button',text:'Edit goals',cls:'mc-writing-goals-edit'});edit.onclick=onEdit;
 if(stats.days.mode!=='off'){
  const bubbles=section.createDiv({cls:'mc-writing-days mc-writing-days-bubbles'});
  for(const day of stats.days.items)bubbles.createSpan({text:day.label,cls:'mc-writing-day'+(day.planned?' is-planned':'')+(day.complete?' is-complete':''),attr:{role:'img','aria-label':`${day.name}${day.planned?', planned':''}: ${day.complete?day.written.toLocaleString()+(day.written===1?' word written':' words written'):'no writing recorded'}`}});
  if(stats.days.goal>0){const progress=bubbles.createSpan({cls:'mc-writing-days-progress'+(stats.days.complete?' is-complete':''),attr:{role:'progressbar','aria-label':'Writing days this week','aria-valuemin':'0','aria-valuemax':String(stats.days.goal),'aria-valuenow':String(Math.min(stats.days.goal,stats.days.count)),'aria-valuetext':`${stats.days.count} of ${stats.days.goal} writing days`}});progress.style.setProperty('--mc-days-progress',Math.min(100,stats.days.count/stats.days.goal*100)+'%');if(stats.days.complete)setIcon(progress,'check');else progress.createSpan({text:`${stats.days.count}/${stats.days.goal}`,attr:{'aria-hidden':'true'}});}
 }
 const goals=stats.words.map(goal=>({...goal,unit:'words'}));
 if(manuscript.chapterGoal>0)goals.push({label:'Chapters',written:manuscript.chapterCount,goal:manuscript.chapterGoal,unit:'chapters'});
 if(manuscript.wordGoal>0)goals.push({label:'Manuscript words',written:manuscript.total,goal:manuscript.wordGoal,unit:'words'});
 renderGoalBars(section,goals);
 return section;
}
function renderGoalBars(section,goals,options={}){
 for(const goal of goals){
  const percent=Math.floor(goal.written/goal.goal*100),complete=goal.written>=goal.goal,row=section.createDiv({cls:'mc-writing-word-goal'+(complete?' is-complete':'')}),label=row.createDiv({cls:'mc-writing-goal-label-row'}),amount=`${goal.written.toLocaleString()} / ${goal.goal.toLocaleString()} ${goal.unit}`,period=({Today:'today','This week':'this week','This month':'this month','This year':'this year'})[goal.label];
  if(options.tasks){row.addClass('mc-goal-subtask');const status=row.createSpan({text:'',cls:'mc-task-circle mc-goal-task-status'+(complete?' is-complete':''),attr:{role:'img','aria-label':complete?'Complete':percent+'% complete'}});if(complete)setIcon(status,'check');row.insertBefore(status,row.children[0]);}
  label.createSpan({text:options.tasks?amount:period?amount+' '+period:amount,cls:'mc-writing-goal-label'});
  label.createSpan({text:percent.toLocaleString()+'%',cls:'mc-writing-goal-percent'});
  const track=row.createDiv({cls:'mc-writing-goal-track',attr:{role:'progressbar','aria-label':goal.label+' goal','aria-valuemin':'0','aria-valuemax':String(goal.goal),'aria-valuenow':String(Math.min(goal.goal,goal.written)),'aria-valuetext':`${goal.written} of ${goal.goal} ${goal.unit}, ${percent}%`}}),fill=track.createDiv({cls:'mc-writing-goal-fill'});fill.style.width=Math.min(100,goal.written/goal.goal*100)+'%';
 }
}
module.exports={writingGoalSettings,writingGoalsSection,renderGoalBars};
