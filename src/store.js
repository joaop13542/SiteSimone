import {firebaseConfig,adminUid,workspaceId,appCheckSiteKey} from '../firebase-config.js?v=3.4';
import {collections,empty} from './domain.js?v=3.8';
import {planChanges,writeRevision} from './transaction.js?v=3.8';
import {signInGoogle,signInSession} from './auth-session.js?v=3.8';
const version='10.14.1';
export const configured=!!(firebaseConfig.apiKey&&firebaseConfig.projectId&&firebaseConfig.authDomain);
let delegatedUid=null;
export const isAdmin=u=>!!u&&u.uid===delegatedUid;
export async function connect(onAuth){
  const [app,a,f]=await Promise.all(['app','auth','firestore'].map(x=>import(`https://www.gstatic.com/firebasejs/${version}/firebase-${x}.js`)));
  const instance=app.getApps().length?app.getApp():app.initializeApp(firebaseConfig);
  if(appCheckSiteKey){const ac=await import(`https://www.gstatic.com/firebasejs/${version}/firebase-app-check.js`);ac.initializeAppCheck(instance,{provider:new ac.ReCaptchaEnterpriseProvider(appCheckSiteKey),isTokenAutoRefreshEnabled:true});}
  const auth=a.getAuth(instance),fire=f.initializeFirestore(instance,{localCache:f.memoryLocalCache()});
  // Não alterar a persistência na inicialização: o SDK recupera a opção usada no login anterior.
  // A escolha explícita de persistência ocorre antes de cada novo login.
  let revision=0,observedRevision=0,commitInFlight=false,revisionListener=null,epoch=0,stopAccess,stopAuth,allowedUid=null,closed=false,lastState='';
  const accessRef=uid=>f.doc(fire,'accessRequestsV3',uid);
  const notify=(u,state,msg='',role='member')=>{const key=`${u?.uid||''}|${state}|${msg}|${role}`;if(closed||key===lastState)return;lastState=key;allowedUid=state==='approved'?u.uid:null;delegatedUid=state==='approved'&&role==='manager'?u.uid:null;onAuth(state==='approved'?u:null,msg,{state,account:u,role});};
  stopAuth=a.onAuthStateChanged(auth,async u=>{
    const ticket=++epoch;stopAccess?.();stopAccess=null;allowedUid=null;delegatedUid=null;lastState='';revision=0;observedRevision=0;commitInFlight=false;revisionListener=null;
    if(!u){notify(null,'signedout');return;}
    const current=()=>!closed&&ticket===epoch&&auth.currentUser?.uid===u.uid;
    try{
      const token=await u.getIdTokenResult();if(!current())return;
      if(token.signInProvider!=='google.com'||!u.emailVerified){notify(u,'error','Entre com uma conta Google verificada.');return;}
      const ref=accessRef(u.uid);
      await f.runTransaction(fire,async tx=>{const doc=await tx.get(ref);if(!doc.exists())tx.set(ref,{uid:u.uid,email:u.email,name:(u.displayName||'').slice(0,200),status:u.uid===adminUid?'approved':'pending',...(u.uid===adminUid?{role:'manager'}:{}),requestedAt:f.serverTimestamp(),updatedAt:f.serverTimestamp()});});
      if(!current())return;
      stopAccess=f.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
        if(!current()||snap.metadata.hasPendingWrites)return;
        if(snap.metadata.fromCache){notify(u,'checking','Aguardando confirmação da conexão com o servidor.');return;}
        const state=snap.data()?.status;
        if(state==='approved')notify(u,'approved','',snap.data()?.role==='manager'?'manager':'member');
        else if(state==='pending')notify(u,'pending','Sua solicitação foi enviada. O administrador precisa liberar seu acesso.');
        else if(state==='rejected')notify(u,'rejected','Sua solicitação não foi aprovada. Entre em contato com o administrador.');
        else if(state==='blocked')notify(u,'blocked','Seu acesso foi bloqueado. Entre em contato com o administrador.');
        else notify(u,'error','Não foi possível verificar sua autorização. Atualize a página.');
      },err=>{if(current())notify(u,'error','Não foi possível verificar sua autorização: '+err.message);});
    }catch(err){if(current())notify(u,'error','Não foi possível verificar sua autorização: '+err.message);}
  });
  const uid=()=>{const id=auth.currentUser?.uid;if(!id||allowedUid!==id)throw Error('Acesso não autorizado.');return id;};
  const root=()=>`workspaces/${workspaceId}`,meta=()=>f.doc(fire,root(),'meta','state');
  const ensure=(id,ticket=epoch)=>{if(epoch!==ticket||uid()!==id)throw Error('A sessão mudou.');};
  const revisions=new WeakMap();
  async function load(){const id=uid(),ticket=epoch;for(let i=0;i<4;i++){const before=await f.getDocFromServer(meta(id));const v=before.data()?.revision||0;const pairs=await Promise.all(collections.map(async k=>[k,(await f.getDocsFromServer(f.collection(fire,root(id),k))).docs.map(x=>({...x.data(),id:x.id}))]));const after=await f.getDocFromServer(meta(id));ensure(id,ticket);if(v===(after.data()?.revision||0)){revision=v;const data=Object.fromEntries(pairs);revisions.set(data,v);return data;}}throw Error('Dados alterados em outra sessão. Tente novamente.');}
  async function commit(prev,next){const id=uid(),ticket=epoch,expected=revisions.get(prev);if(expected===undefined)throw Error('Sessão ou versão dos dados inválida. Atualize a página.');const changes=planChanges(collections,prev,next);if(!changes.length){revisions.set(next,expected);return;}commitInFlight=true;try{await f.runTransaction(fire,tx=>writeRevision(tx,{meta:meta(id),record:(k,x)=>f.doc(fire,root(id),k,x),expected,changes,ensure:()=>ensure(id,ticket)}));ensure(id,ticket);revision=expected+1;revisions.set(next,revision);}finally{if(ticket===epoch){commitInFlight=false;if(observedRevision>revision)revisionListener?.();}}}
  function requireAdmin(){uid();if(!isAdmin(auth.currentUser))throw Error('Apenas o administrador pode gerenciar acessos.');}
  return {load,commit,googleLogin:(remember=false)=>signInGoogle(a,auth,remember),login:(e,p)=>signInSession(a,auth,e,p),logout:()=>a.signOut(auth),reset:e=>a.sendPasswordResetEmail(auth,e),
    watch:(cb,onError)=>{const id=uid();const notifyRevision=()=>{if(allowedUid===id&&!commitInFlight&&observedRevision>revision)cb();};revisionListener=notifyRevision;const stop=f.onSnapshot(meta(id),{includeMetadataChanges:true},s=>{if(allowedUid===id&&!s.metadata.hasPendingWrites&&!s.metadata.fromCache){observedRevision=Math.max(observedRevision,s.data()?.revision||0);notifyRevision();}},onError);return ()=>{stop();if(revisionListener===notifyRevision)revisionListener=null;};},
    watchRequests:(cb,onError)=>{requireAdmin();return f.onSnapshot(f.collection(fire,'accessRequestsV3'),{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)cb(snap.docs.map(x=>({...x.data(),uid:x.id})));},onError);},
    setAccess:async(id,status)=>{requireAdmin();const actor=uid();if(id===actor||!['approved','rejected','blocked'].includes(status))throw Error('Operação inválida.');await f.runTransaction(fire,async tx=>{const actorDoc=await tx.get(accessRef(actor)),ref=accessRef(id),doc=await tx.get(ref);ensure(actor);if(actorDoc.data()?.status!=='approved'||actorDoc.data()?.role!=='manager')throw Error('Permissão administrativa revogada.');if(!doc.exists())throw Error('Solicitação inexistente.');if(doc.data().status!==status)tx.update(ref,{status,updatedAt:f.serverTimestamp(),decidedBy:actor});});},
    setRole:async(id,role)=>{requireAdmin();const actor=uid();if(id===actor||!['member','manager'].includes(role))throw Error('Operação inválida.');await f.runTransaction(fire,async tx=>{const actorDoc=await tx.get(accessRef(actor)),ref=accessRef(id),doc=await tx.get(ref);ensure(actor);if(actorDoc.data()?.status!=='approved'||actorDoc.data()?.role!=='manager')throw Error('Permissão administrativa revogada.');if(!doc.exists()||doc.data().status!=='approved')throw Error('Autorize a conta primeiro.');if(doc.data().role!==role)tx.update(ref,{role,updatedAt:f.serverTimestamp(),decidedBy:actor});});},
    disconnect:()=>{closed=true;epoch++;allowedUid=null;delegatedUid=null;stopAccess?.();stopAuth?.();}
  };
}
export function demoStore(){let data=empty();return {load:async()=>structuredClone(data),commit:async(_,n)=>{data=structuredClone(n);},logout:async()=>{},watch:()=>()=>{}};}
