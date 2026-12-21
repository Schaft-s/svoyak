import {decemberLayout} from './content-layout.mjs';
export function migrateRoundLayout(db,pack,state){
 db.exec('CREATE TABLE IF NOT EXISTS migrations(id TEXT PRIMARY KEY)');
 const key='2026-12-11-casino-round3-films-round2';if(db.prepare('SELECT id FROM migrations WHERE id=?').get(key))return state;
 const byId=new Map(pack.cards.map(c=>[c.id,c]));const rounds={CAS:3,FIL:2};
 db.exec('BEGIN IMMEDIATE');try{
  for(const row of db.prepare('SELECT * FROM overrides').all()){
   const round=rounds[byId.get(row.id)?.topic];if(!round)continue;
   const c=JSON.parse(row.json);c.round=round;db.prepare('UPDATE overrides SET json=? WHERE id=?').run(JSON.stringify(c),row.id);
  }
  for(const snapshot of [state,...state.undo]){const round=rounds[byId.get(snapshot.current?.id)?.topic];if(round)snapshot.round=round;}
  db.prepare('INSERT OR REPLACE INTO state VALUES(1,?)').run(JSON.stringify(state));
  db.prepare('INSERT INTO migrations VALUES(?)').run(key);db.exec('COMMIT');return state;
 }catch(e){db.exec('ROLLBACK');throw e}
}

export function migrateDecemberGameplay(db,pack,state){
 const key='2026-12-12-oral-survey-round-values';if(db.prepare('SELECT id FROM migrations WHERE id=?').get(key))return state;
 db.exec('BEGIN IMMEDIATE');try{
  for(const row of db.prepare('SELECT * FROM overrides').all()){
   const c=decemberLayout(JSON.parse(row.json));db.prepare('UPDATE overrides SET json=? WHERE id=?').run(JSON.stringify(c),row.id);
  }
  const cards=new Map(pack.cards.map(c=>[c.id,c]));
  for(const snapshot of [state,...state.undo]){const c=cards.get(snapshot.current?.id);if(c){snapshot.round=c.round;if(c.mode==='survey'){snapshot.current.deadline=null;snapshot.current.pauseRemaining=null}if(c.enabled===false){snapshot.current=null;snapshot.phase='board'}}}
  db.prepare('INSERT OR REPLACE INTO state VALUES(1,?)').run(JSON.stringify(state));db.prepare('INSERT INTO migrations VALUES(?)').run(key);db.exec('COMMIT');return state;
 }catch(e){db.exec('ROLLBACK');throw e}
}
