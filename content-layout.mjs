// One-time content revision. Values stored in cards are final game points.
export function decemberLayout(card){
 const c=structuredClone(card);const t=c.topic;
 if(t==='DOG')c.round=2;if(t==='PRI')c.round=3;
 let base=c.baseValue??c.value??0;
 if(t==='CAR'){base={CAR01:100,CAR06:200,CAR03:300,CAR05:400,CAR07:500}[c.id]??base;c.rank=base/100}
 if(t==='GEO'){base=['GEO01','GEO02'].includes(c.id)?300:500}
 if(t==='HYB'){
  const prices={HYB12:100,HYB14:200,HYB15:300,HYB16:400,HYB13:500,HYB18:600};
  if(prices[c.id]){base=prices[c.id];c.rank=base/100}if(c.id==='HYB11')c.enabled=false;
 }
 if(t==='PRI')base=c.rank*100;
 if(c.id==='CAP03'){c.seconds=30;c.prompt='За 30 секунд постройте максимально высокую башню из любых неодушевлённых предметов. После сигнала уберите руки.';c.hostNote='Материалы выбирают сами команды из доступных предметов. Измерять от поверхности основания до верхней точки. Засчитывается башня, простоявшая без поддержки не менее 3 секунд после сигнала. Побеждает самая высокая; при равенстве награда всем победителям.';c.materials='Любые доступные неодушевлённые предметы, рулетка для измерения.'}
 if(c.id==='CAP04')c.enabled=false;
 c.baseValue=base;c.roundMultiplier=c.round;c.value=base*c.round;
 if(c.mode==='nearest')c.penaltyValue=(c.basePenaltyValue??150)*c.round;
 if(c.mode==='survey'){c.seconds=0;c.table=c.table.map(r=>({...r,basePoints:r.basePoints??r.points,points:(r.basePoints??r.points)*c.round}));c.hostNote='Ответы команды называют вслух по очереди; ведущий отмечает соответствующую строку. Таймера нет. На проекторе и телефонах варианты скрыты до раскрытия. Начисляются баллы из таблицы с учётом множителя раунда.'}
 return c;
}
