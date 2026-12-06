// Restauração aditiva: nunca altera um cadastro existente.
// A comparação de JSON não depende da ordem das propriedades dos objetos.
export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') return '{' + Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}
export const sameRecord = (a,b) => canonical(a)===canonical(b);
const minimized = (db,id) => db.activity.some(x=>x.kind==='LGPD: cadastro minimizado' && x.ref===id);
export function deletedInHistory(db,k,id){return db.activity.some(x=>x.kind==='Exclusão de cadastro'&&x.ref===id&&x.description===(k==='clients'?'Cliente excluído definitivamente.':'Produto excluído definitivamente.'));}
export function assertDeletionRecovery(current,incoming,k,record){
  if(!record.deletedAt&&(deletedInHistory(current,k,record.id)||deletedInHistory(incoming,k,record.id)))throw Error('Cadastro excluído intencionalmente: não pode ser restaurado.');
}
export function assertPrivacyRecovery(current,incoming,client) {
  if ((minimized(current,client.id)||minimized(incoming,client.id)) && !client.privacyMinimizedAt) throw Error('Cadastro com minimização registrada: não é permitido recuperar dados pessoais antigos.');
}
export function planMissingClients(current,incoming) {
  const existing=new Map(current.clients.map(c=>[c.id,c]));
  const seen=new Set(), add=[], ignored=[], protectedClients=[];
  for(const c of incoming.clients){
    if(!c||typeof c.id!=='string'||!c.id||seen.has(c.id))throw Error('Cadastro duplicado ou inválido no backup.');
    seen.add(c.id);
    if(c.deletedAt||existing.get(c.id)?.deletedAt||deletedInHistory(current,'clients',c.id)||deletedInHistory(incoming,'clients',c.id)){protectedClients.push(c.id);continue;}
    if(existing.has(c.id)) {ignored.push(c.id);continue;}
    // Não recriar dados pessoais que já passaram por minimização.
    if(c.privacyMinimizedAt||minimized(current,c.id)||minimized(incoming,c.id)){protectedClients.push(c.id);continue;}
    if(typeof c.name!=='string'||!c.name.trim()||c.name.length>300||typeof c.active!=='boolean')throw Error('Cadastro ausente inválido no backup: '+c.id);
    add.push(c);
  }
  return {add,ignored,protectedClients};
}
export function applyMissingClients(current,incoming,previewIds){
  const plan=planMissingClients(current,incoming);
  if(!sameRecord(plan.add.map(c=>c.id).sort(),[...previewIds].sort()))throw Error('Os cadastros mudaram desde a prévia. Abra o backup novamente.');
  if(plan.add.length>489)throw Error('Mais de 489 cadastros ausentes. Divida o backup.');
  current.clients.push(...structuredClone(plan.add));
  return plan;
}
