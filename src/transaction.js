import {sameRecord} from './backup-recovery.js?v=3.7';
export function planChanges(collections,prev,next){
 const changes=[];
 for(const k of collections){const old=new Map(prev[k].map(x=>[x.id,x])),seen=new Set();
  for(const x of next[k]){if(seen.has(x.id))throw Error('Registro duplicado na operação.');seen.add(x.id);if(!old.has(x.id)||!sameRecord(old.get(x.id),x))changes.push([k,x,!old.has(x.id)]);old.delete(x.id);}
  if(old.size)throw Error('Exclusão definitiva não permitida.');
 }
 if(changes.length>490)throw Error('Operação excede o limite seguro de uma transação. Divida o backup.');
 return changes;
}
export async function writeRevision(tx,{meta,record,expected,changes,ensure}){
 ensure();const m=await tx.get(meta);ensure();
 if((m.data()?.revision||0)!==expected)throw Error('Outra sessão modificou os dados. Atualize a página antes de tentar novamente.');
 for(const [k,x,isNew] of changes){if(isNew&&(await tx.get(record(k,x.id))).exists())throw Error('Um registro novo já existe no banco. Recarregue a página para evitar sobrescrita.');}
 ensure();for(const [k,x] of changes)tx.set(record(k,x.id),x);tx.set(meta,{revision:expected+1});
}
