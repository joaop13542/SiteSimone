// Apenas o SDK Firebase Auth administra as credenciais e a persistência.
// A autorização comercial continua sendo confirmada no Firestore a cada sessão.
export async function signInGoogle(sdk,auth,remember=false){
  await sdk.setPersistence(auth,remember===true?sdk.browserLocalPersistence:sdk.browserSessionPersistence);
  const provider=new sdk.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  return sdk.signInWithPopup(auth,provider);
}
// A via de e-mail (não apresentada na tela) permanece limitada à sessão.
export async function signInSession(sdk,auth,email,password){
  await sdk.setPersistence(auth,sdk.browserSessionPersistence);
  return sdk.signInWithEmailAndPassword(auth,email,password);
}
