// Exclusão de cadastro: remove conteúdo, conserva apenas marcador irreversível.
import {audit,now} from './domain.js?v=3.9';
export const isDeleted=x=>!!x&&Object.hasOwn(x,'deletedAt');
export const visibleCatalog=rows=>rows.filter(x=>!isDeleted(x));
export function deletionBlock(db,k,id){
 if(!['clients','products'].includes(k))return 'Tipo de cadastro não permitido.';
 const x=db[k].find(r=>r.id===id);
 if(!x||isDeleted(x))return 'Cadastro não encontrado ou já excluído.';
 if(x.privacyMinimizedAt)return 'Cadastro protegido por minimização; não pode ser excluído novamente.';
 const related=r=>k==='clients'?(r.client?.id===id||r.clientId===id):(r.items||[]).some(i=>i.productId===id)||r.productId===id;
 if(db.quotes.some(related)||db.orders.some(related)||db.movements.some(related))return 'Este cadastro possui histórico comercial vinculado. Use Arquivar para preservar os registros.';
 if(k==='clients'&&db.activity.some(r=>r.ref===id&&String(r.kind).startsWith('LGPD:')))return 'Este cadastro possui histórico de privacidade vinculado. Use Arquivar e revise a retenção.';
 return '';
}
export function deleteCatalog(db,k,id,authorized){
 if(!authorized)throw Error('Somente administradoras podem excluir cadastros.');
 const block=deletionBlock(db,k,id);if(block)throw Error(block);
 const x=db[k].find(r=>r.id===id),at=now();
 db[k][db[k].indexOf(x)]={id,name:'Cadastro excluído',active:false,deletedAt:at};
 audit(db,'Exclusão de cadastro',id,k==='clients'?'Cliente excluído definitivamente.':'Produto excluído definitivamente.');
}
export function assertQuoteCatalog(db,q){
 if(!db.clients.some(x=>x.id===q.client?.id&&!isDeleted(x)))throw Error('Cliente indisponível. Selecione outro cliente.');
 if((q.items||[]).some(i=>!db.products.some(x=>x.id===i.productId&&!isDeleted(x))))throw Error('Há produto excluído ou indisponível no orçamento. Remova o item antes de salvar.');
}
export function validDeleted(x){return isDeleted(x)&&Object.keys(x).sort().join(',')==='active,deletedAt,id,name'&&x.active===false&&x.name==='Cadastro excluído'&&typeof x.deletedAt==='string'&&x.deletedAt.length>0&&x.deletedAt.length<=40;}
