# Essência V1 — pacote reduzido para publicação

Este pacote contém os mesmos sete arquivos estáticos da V1, sem modificar código, aparência ou funcionalidades. Preserve o ZIP completo original para manutenção e testes. Não inclua backups ou dados pessoais no GitHub.

## Configuração inicial (uma única vez)
1. Em https://console.firebase.google.com/ crie um projeto no plano Spark. Crie o Firestore em modo produção.
2. Em Authentication, habilite e-mail/senha e crie a conta autorizada. Copie seu UID.
3. Registre um aplicativo Web em Configurações do projeto. Copie apiKey, authDomain, projectId e appId para dist/firebase-config.js; preencha também authorizedUid com o UID da conta.
4. Substitua SUBSTITUA_PELO_UID_AUTORIZADO em firestore.rules pelo mesmo UID. Não inclua senhas ou chaves administrativas em nenhum arquivo.
5. Instale Node.js e, pelo terminal, execute npm install -g firebase-tools. Entre na pasta extraída e execute:

   firebase login
   firebase deploy --only firestore:rules,firestore:indexes --project SEU_PROJECT_ID
   firebase deploy --only hosting --project SEU_PROJECT_ID

6. Confirme o domínio autorizado em Authentication > Configurações. Abra a URL retornada pelo Hosting e teste o login, persistência e regras com dados fictícios antes de inserir dados reais.

## GitHub
Se desejar versionar, envie o conteúdo extraído, mantendo a estrutura de pastas. Prefira repositório privado. Enviar os arquivos ao GitHub, por si só, não configura o banco nem publica no Firebase Hosting. Não há necessidade de npm install ou npm run build para este pacote; o site já está em dist/.

## Limitações
As mesmas da V1: integração real com Firebase, regras e interface no navegador ainda não foram validadas neste ambiente. Consulte a documentação e testes no ZIP original. O modo demonstração não armazena dados permanentemente. A hospedagem não foi executada.
