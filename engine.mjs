import crypto from 'node:crypto';
import {readFileSync} from 'node:fs';
export const bets=JSON.parse(readFileSync(new URL('./bets.json',import.meta.url)));
const betMap=new Map(bets.map(b=>[b.id,b]));
export const red=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
export const uid=()=>crypto.randomUUID();
export function initial(){return {revision:0,phase:'lobby',round:1,teams:[],played:[],current:null,history:[],undo:[],registrationOpen:true,surveyCount:0,settings:{maxStake:500}}}
export function fail(message,status=400){const e=new Error(message);e.status=status;throw e}
export function number(value){const s=String(value).trim().replace(/\s/g,'').replace(',','.');if(!/^-?\d+(\.\d{1,2})?$/.test(s))fail('Введите число, не более двух знаков после запятой.');const n=Number(s);if(!Number.isFinite(n)||Math.abs(n)>1e12)fail('Слишком большое число.');return n}
export function snapshot(s){return structuredClone({phase:s.phase,round:s.round,played:s.played,current:s.current,surveyCount:s.surveyCount,scores:Object.fromEntries(s.teams.map(t=>[t.id,t.score]))})}
function record(s,text,changes={}){s.history.push({id:uid(),at:Date.now(),text,changes});s.history=s.history.slice(-1000)}
function score(s,id,delta){const t=s.teams.find(t=>t.id===id);if(!t)fail('Команда не найдена.');t.score+=delta}
export function currentCard(s,cards){return cards.find(c=>c.id===s.current?.id)}
export function isCollective(c){return ['nearest','price','survey','roulette'].includes(c.mode)}
export function startWindow(s,c,now=Date.now(),seconds){s.phase='open';s.current.window=uid();s.current.startedAt=now;s.current.deadline=c.mode==='survey'?null:now+1000*(seconds??c.seconds??20);s.current.winner=null}
function nextSurvey(s,c,now){s.current.turnIndex++;if(s.current.turnIndex>=s.current.order.length){s.phase='locked';s.current.deadline=null}else startWindow(s,c,now)}
export function allAnswered(s){return s.current.order.every(id=>Object.hasOwn(s.current.answers,id))}
export function settle(s,c){if(s.current.settled)return;const a=s.current.answers,delta={};const active=s.current.order;
 if(c.mode==='nearest'||c.mode==='price'){
  const vals=active.filter(id=>typeof a[id]==='number');const target=Math.round(Number(c.answer)*100);const diff=Object.fromEntries(vals.map(id=>[id,Math.abs(Math.round(a[id]*100)-target)]));
  if(vals.length){const min=Math.min(...Object.values(diff)),max=Math.max(...Object.values(diff));for(const id of vals){delta[id]=diff[id]===min?Number(c.value||300):0;if(c.mode==='nearest'){if(min===max&&min!==0&&vals.length>1)delta[id]=0;else if(max>min&&diff[id]===max)delta[id]=-(c.penaltyValue??Math.round((c.value||300)/2))}}}
 }else if(c.mode==='survey')for(const id of active)delta[id]=c.table.find(r=>r.choice===a[id])?.points??0;
 else if(c.mode==='roulette'){
  if(c.variant==='three-choice'){const answer=c.result===0?'Зеро':red.has(c.result)?'Красное':'Чёрное';for(const id of active)delta[id]=a[id]===answer?(c.value||100):0}
  else for(const id of active)delta[id]=(a[id]||[]).reduce((v,line)=>{const b=betMap.get(line.id);return v+(b.numbers.includes(c.result)?line.stake*b.profit:-line.stake)},0);
 }
 for(const [id,d] of Object.entries(delta))score(s,id,d);
 s.current.deltas={...(s.current.deltas||{}),...delta};s.current.settled=true;record(s,'Итог '+c.id,delta);
}
export function transition(s,cards,actor,cmd,now=Date.now()){
 const c=currentCard(s,cards),cur=s.current;const host=actor.role==='host';
 const hostOnly=['open','start','judge','lock','reveal','board','pause','resume','reopen','award','score','undo','round','finish','registration','assign','hint','reset','surveySkip','surveyAnswer','transfer'];
 if(hostOnly.includes(cmd.type)&&!host)fail('Только ведущий.',403);
 if(!host&&actor.role!=='player')fail('Экран только для просмотра.',403);
 if(['buzz','answer'].includes(cmd.type)){
  if(!cur||cmd.instance!==cur.instance||cmd.window!==cur.window)fail('Это окно ответа уже закрыто.',409);
  if(s.phase!=='open'||(cur.deadline&&now>=cur.deadline))fail('Приём ответов закрыт.',409);
  if(!cur.order.includes(actor.teamId))fail('Команда не участвует в этом вопросе.',403);
 }
 if(host&&['start','judge','lock','reveal','pause','resume','reopen','award','assign','hint','surveySkip','surveyAnswer'].includes(cmd.type)&&cmd.instance!==cur?.instance)fail('Вопрос уже изменился. Обновите экран.',409);
 const before=host&&cmd.type!=='undo'?snapshot(s):null;
 switch(cmd.type){
 case 'open':{
  if(!['board','lobby','revealed','finished'].includes(s.phase))fail('Сначала завершите текущий вопрос.');
  const next=cards.find(x=>x.id===cmd.id);if(!next)fail('Вопрос не найден.');if(s.played.includes(next.id))fail('Вопрос уже сыгран. Для повторения отмените его результат.');
  if(next.topic==='CAS'){const prev=cards.filter(x=>x.topic==='CAS'&&x.rank<next.rank);if(prev.some(x=>!s.played.includes(x.id)))fail('Открывайте казино по порядку.');}
  const order=s.teams.filter(t=>!t.disabled).map(t=>t.id);if(!order.length)fail('Сначала подключите команды.');
  if(next.mode==='survey'){const n=s.surveyCount%order.length;order.push(...order.splice(0,n));s.surveyCount++;}
  s.round=next.round;s.phase='prepared';s.current={id:next.id,instance:uid(),window:uid(),order,turnIndex:0,answers:{},excluded:[],failed:[],winner:null,deadline:null,settled:false,deltas:{},showHint:false,exclusive:next.mode==='buzz'?(cmd.exclusive||null):null};
  if(next.mode==='buzz'&&cmd.exclusive&&!order.includes(cmd.exclusive))fail('Команда для кота не найдена.');record(s,'Открыт '+next.id);if(cmd.autostart)startWindow(s,next,now);break;
 }
 case 'start':if(s.phase!=='prepared')fail('Вопрос уже запущен.');startWindow(s,c,now);break;
 case 'buzz':{
  if(c.mode!=='buzz')fail('Здесь нужен другой тип ответа.');if(cur.excluded.includes(actor.teamId))fail('Вы уже отвечали.');if(cur.exclusive&&cur.exclusive!==actor.teamId)fail('Отвечает назначенная команда.');
  cur.winner=actor.teamId;cur.buzzedAt=now;cur.remaining=Math.max(0,cur.deadline-now);cur.deadline=null;s.phase='buzzed';record(s,'Первый сигнал: '+s.teams.find(t=>t.id===actor.teamId).name);break;
 }
 case 'answer':{
  if(Object.hasOwn(cur.answers,actor.teamId))fail('Ответ уже принят.',409);
  if(c.id==='CAP05'){if(now-cur.startedAt<8000)fail('Сначала досмотрите картинку.');const text=String(cmd.value||'').trim();if(!text||text.length>1200)fail('Перечислите предметы, до 1200 символов.');cur.answers[actor.teamId]=text}
  else if(c.mode==='nearest'||c.mode==='price'){const n=number(cmd.value);if(c.mode==='price'&&(!Number.isInteger(n)||n<0))fail('Цена — целое неотрицательное число.');cur.answers[actor.teamId]=n}
  else if(c.mode==='survey'){fail('В этом раунде ответ отмечает ведущий.',403);
  }else if(c.mode==='roulette'){
   if(c.variant==='three-choice'){if(!['Красное','Чёрное','Зеро'].includes(cmd.value))fail('Выберите цвет или зеро.');cur.answers[actor.teamId]=cmd.value}
   else {if(!Array.isArray(cmd.value)||cmd.value.length>40)fail('Некорректный купон.');let sum=0;for(const x of cmd.value){if(!betMap.has(x.id)||!Number.isInteger(x.stake)||x.stake<1)fail('Проверьте ставку.');sum+=x.stake}if(sum>s.settings.maxStake)fail('Лимит: '+s.settings.maxStake+' баллов за спин.');cur.answers[actor.teamId]=cmd.value.map(x=>({id:x.id,stake:x.stake}))}
  }else fail('Это устный или капитанский вопрос.');
  if(c.mode!=='survey'&&allAnswered(s)){s.phase='locked';cur.deadline=null}break;
 }
 case 'judge':{
  if(s.phase!=='buzzed'||!cur.winner)fail('Нет отвечающей команды.');if(!['correct','wrong','skip'].includes(cmd.verdict))fail('Неизвестная оценка.');
  const id=cur.winner,amount=Number(c.value)||100,delta=cmd.verdict==='correct'?amount:cmd.verdict==='wrong'?-amount:0;score(s,id,delta);cur.deltas[id]=(cur.deltas[id]||0)+delta;record(s,`${c.id}: ${cmd.verdict}`,{[id]:delta});cur.excluded.push(id);if(cmd.verdict==='wrong')(cur.failed??=[]).push(id);
  if(cmd.verdict==='correct'){s.phase='revealed';cur.settled=true;cur.winner=null;s.played.push(c.id)}
  else if(cur.exclusive||cur.order.every(id=>cur.excluded.includes(id))){s.phase='locked';cur.winner=null}
  else startWindow(s,c,now,10);break;
 }
 case 'lock':if(!['open','buzzed','prepared'].includes(s.phase))fail('Нельзя закрыть этот этап.');s.phase='locked';cur.deadline=null;cur.winner=null;break;
 case 'reveal':{
  if(!['locked','prepared'].includes(s.phase))fail('Сначала закройте приём ответов.');
  if(c.mode==='roulette'){s.phase='spinning';cur.spinEndsAt=now+4500;cur.deadline=null;record(s,'Запущено раскрытие рулетки '+c.id)}
  else {settle(s,c);s.phase='revealed';if(!s.played.includes(c.id))s.played.push(c.id)}break;
 }
 case 'board':{
  if(!['lobby','revealed','prepared','locked','finished','board'].includes(s.phase))fail('Закройте текущий этап перед возвратом к доске.');
  if(cur&&!s.played.includes(cur.id)&&cmd.markPlayed)s.played.push(cur.id);s.current=null;s.phase='board';break;
 }
 case 'hint':if(!cur)fail('Нет вопроса.');cur.showHint=!cur.showHint;break;
 case 'assign':if(!['open','buzzed','locked'].includes(s.phase)||c.mode!=='buzz')fail('Назначить ответ можно в устном вопросе.');if(!cur.order.includes(cmd.teamId))fail('Нет команды.');cur.winner=cmd.teamId;cur.deadline=null;s.phase='buzzed';break;
 case 'pause':if(!['open','buzzed'].includes(s.phase))fail('Этот этап не нуждается в паузе.');cur.pausePhase=s.phase;cur.pauseRemaining=cur.deadline?Math.max(0,cur.deadline-now):null;cur.elapsed=now-cur.startedAt;s.phase='paused';cur.deadline=null;break;
 case 'resume':if(s.phase!=='paused')fail('Пауза не включена.');s.phase=cur.pausePhase||'open';cur.startedAt=now-(cur.elapsed||0);if(s.phase==='open')cur.deadline=c.mode==='survey'?null:now+(cur.pauseRemaining??20000);cur.window=uid();break;
 case 'reopen':if(!['locked','paused'].includes(s.phase)||cur.settled)fail('Нельзя переоткрыть начисленный вопрос.');if(cmd.clear){cur.answers={};cur.excluded=[];cur.failed=[];cur.turnIndex=0}startWindow(s,c,now);break;
 case 'award':{
  if(c.mode!=='manual'||!['locked','revealed'].includes(s.phase))fail('Закройте капитанское испытание.');if(cur.awarded)fail('Награды уже начислены. Используйте отмену.');if(!Array.isArray(cmd.teamIds))fail('Выберите победителей.');const changes={};for(const id of new Set(cmd.teamIds)){if(!cur.order.includes(id))fail('Нет команды.');score(s,id,c.value||500);changes[id]=c.value||500}cur.awarded=true;cur.deltas=changes;record(s,'Капитанские '+c.id,changes);settle(s,c);s.phase='revealed';if(!s.played.includes(c.id))s.played.push(c.id);break;
 }
 case 'score':{
  const t=s.teams.find(x=>x.id===cmd.teamId);if(!t)fail('Нет команды.');const n=number(cmd.value);if(!Number.isInteger(n)||Math.abs(n)>1e8)fail('Баллы должны быть целыми, до 100 млн.');const d=cmd.absolute?n-t.score:n;score(s,t.id,d);record(s,'Правка счёта: '+(String(cmd.reason||'Решение ведущего').slice(0,200)),{[t.id]:d});break;
 }
 case 'transfer':{
  const n=number(cmd.value);if(!Number.isInteger(n)||n<1||n>1e6||cmd.from===cmd.to)fail('Проверьте перевод.');score(s,cmd.from,-n);score(s,cmd.to,n);record(s,'Перевод баллов',{[cmd.from]:-n,[cmd.to]:n});break;
 }
 case 'undo':{
  const prev=s.undo.pop();if(!prev)fail('Нечего отменять.');for(const t of s.teams)if(Object.hasOwn(prev.scores,t.id))t.score=prev.scores[t.id];for(const k of ['phase','round','played','current','surveyCount'])s[k]=prev[k];if(s.current){s.current.window=uid();if(['open','buzzed','spinning'].includes(s.phase)){s.current.pausePhase=s.phase==='buzzed'?'buzzed':'open';s.current.pauseRemaining=20000;s.current.elapsed=0;s.current.deadline=null;s.phase='paused'}}record(s,'Отмена последнего действия ведущего');break;
 }
 case 'round':if(![1,2,3].includes(cmd.round)||!['board','lobby','finished'].includes(s.phase))fail('Раунд меняется на доске.');s.round=cmd.round;s.phase='board';break;
 case 'finish':s.phase='finished';s.current=null;record(s,'Игра завершена');break;
 case 'registration':s.registrationOpen=!!cmd.open;break;
 case 'surveyAnswer':{
  if(c?.mode!=='survey'||s.phase!=='open')fail('Нет активного устного хода.');
  const teamId=cur.order[cur.turnIndex];if(cmd.teamId!==teamId||cmd.window!==cur.window)fail('Сейчас отвечает другая команда.',409);
  if(!c.choices.includes(cmd.value)||Object.values(cur.answers).includes(cmd.value))fail('Этот вариант уже отмечен или недоступен.');
  cur.answers[teamId]=cmd.value;nextSurvey(s,c,now);break;
 }
 case 'surveySkip':if(c.mode!=='survey'||s.phase!=='open')fail('Нет активного хода.');cur.answers[cur.order[cur.turnIndex]]=null;nextSurvey(s,c,now);break;
 case 'reset':if(cmd.confirm!=='НОВАЯ ИГРА')fail('Введите НОВАЯ ИГРА для сброса.');s.played=[];s.current=null;s.phase='lobby';s.round=1;s.surveyCount=0;s.teams.forEach(t=>t.score=0);record(s,'Начата новая игра');break;
 default:fail('Неизвестное действие.');
 }
 if(before){s.undo.push(before);s.undo=s.undo.slice(-50)}s.revision++;return s;
}
export function tick(s,cards,now=Date.now()){
 const c=currentCard(s,cards),cur=s.current;if(!c)return false;
 if(s.phase==='spinning'&&now>=cur.spinEndsAt){s.undo.push(snapshot(s));s.undo=s.undo.slice(-50);settle(s,c);s.phase='revealed';if(!s.played.includes(c.id))s.played.push(c.id);s.revision++;return true}
 if(s.phase==='open'&&cur.deadline&&now>=cur.deadline){if(c.mode==='survey'){cur.deadline=null}else{s.phase='locked';cur.deadline=null}s.revision++;return true}return false;
}

// Removing a roster entry must not leave a ghost respondent or survey turn.
export function removeTeam(s,cards,teamId,now=Date.now()){
 const removed=s.teams.find(t=>t.id===teamId);if(!removed)fail('Команда не найдена.',404);
 s.teams=s.teams.filter(t=>t.id!==teamId);const cur=s.current,c=currentCard(s,cards);
 if(cur){
  const wasActive=cur.order[cur.turnIndex]===teamId,wasWinner=cur.winner===teamId,oldTurn=cur.order[cur.turnIndex],oldIndex=cur.turnIndex;
  cur.order=cur.order.filter(id=>id!==teamId);cur.excluded=cur.excluded.filter(id=>id!==teamId);cur.failed=(cur.failed||[]).filter(id=>id!==teamId);delete cur.answers[teamId];delete cur.deltas[teamId];
  if(cur.exclusive===teamId)cur.exclusive=null;if(wasWinner)cur.winner=null;
  if(!cur.order.length){s.current=null;s.phase=s.teams.length?'board':'lobby'}
  else if(c?.mode==='survey'){
   cur.turnIndex=wasActive?Math.min(oldIndex,cur.order.length):Math.max(0,cur.order.indexOf(oldTurn));
   if(['open','paused'].includes(s.phase)){
    if(cur.turnIndex>=cur.order.length||allAnswered(s)){s.phase='locked';cur.deadline=null}
    else if(wasActive&&s.phase==='open')startWindow(s,c,now);
    else if(wasActive&&s.phase==='paused'){cur.pausePhase='open';cur.pauseRemaining=null;cur.elapsed=0;cur.window=uid()}
   }
  }else if(wasWinner&&s.phase==='buzzed'){
   if(cur.order.every(id=>cur.excluded.includes(id))){s.phase='locked';cur.deadline=null}else startWindow(s,c,now,10);
  }else if(wasWinner&&s.phase==='paused'){
   cur.pausePhase='open';cur.pauseRemaining=10000;cur.elapsed=0;cur.window=uid();
  }else if(['open','paused'].includes(s.phase)&&isCollective(c)&&allAnswered(s)){s.phase='locked';cur.deadline=null}
 }
 // Older snapshots refer to the previous roster and must not restore deleted IDs.
 s.undo=[];record(s,'Удалена команда «'+removed.name+'»');s.revision++;return s;
}
