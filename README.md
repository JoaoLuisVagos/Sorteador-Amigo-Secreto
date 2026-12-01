# Amigo secreto

O front-end e a API Node.js são publicados juntos no Render, e os dados ficam no PostgreSQL do Supabase. Cada participante escolhe o próprio nome, informa o próprio e-mail e clica em **Receber meu sorteio**. Só então o servidor sorteia um destinatário e envia o resultado por e-mail. Os 13 nomes fornecidos já vêm cadastrados. Nenhum resultado é criado antecipadamente; cada solicitação salva somente o par daquela pessoa. Os pares anteriores impedem auto-sorteio, nomes repetidos e pares recíprocos. O resultado não aparece na página nem na API pública. A lista fica verde quando o envio é confirmado e vermelha enquanto aguarda.

## Publicar o banco no Supabase

1. Crie um projeto no [Supabase](https://supabase.com/dashboard).
2. No projeto, abra **Connect** e copie a connection string PostgreSQL do **Session pooler**. O pooler de sessão funciona melhor quando a API hospedada não tem saída IPv6 garantida.
3. Guarde a URL como segredo; ela inclui usuário e senha. Copie a URL completa que começa com `postgresql://`.
4. Em **Database → Settings → SSL Configuration**, baixe o certificado raiz do servidor. No Render, configure o conteúdo PEM completo como `DB_SSL_CA`. A API valida o certificado e o hostname durante o TLS. Ela cria a tabela e cadastra os 13 nomes na primeira inicialização.

O plano gratuito do Supabase pode pausar projetos com pouca atividade após sete dias. Para evitar a pausa automática, use um plano pago. A API continuará guardando o estado de cada sorteio no PostgreSQL do Supabase.

## Publicar a API e o front-end no Render

O arquivo `render.yaml` configura o serviço web com Node.js 22, comando de build, inicialização e health check. Para publicar:

1. Envie este repositório ao GitHub.
2. No [Render Dashboard](https://dashboard.render.com/), escolha **New → Blueprint**, conecte o repositório e confirme a criação do serviço `amigo-secreto`.
3. No painel do serviço, preencha `DATABASE_URL`, `DB_SSL_CA`, `GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` e `GMAIL_REFRESH_TOKEN`. O Render fornece `PORT` automaticamente.
4. Aguarde o deploy ficar **Live** e teste `/api/health`. Compartilhe a URL pública do serviço com os participantes.

O Blueprint usa o plano gratuito do Render. Serviços Free podem dormir após 15 minutos sem tráfego e demorar cerca de um minuto para despertar; a primeira visita após esse período pode esperar. O workflow de health check tenta manter a API ativa, mas o agendamento gratuito não garante disponibilidade contínua.

### Verificação periódica de saúde

O workflow `.github/workflows/keepalive.yml` consulta `GET /api/health` a cada 10 minutos. Esse endpoint verifica o PostgreSQL com `SELECT 1`, então uma chamada bem-sucedida também gera atividade no banco. Para ativar o workflow, no GitHub abra **Settings → Secrets and variables → Actions → Variables**, crie a variável `RENDER_HEALTH_URL` com a URL pública completa, por exemplo `https://amigo-secreto.onrender.com/api/health`, e deixe o workflow na branch padrão do repositório. Também é possível executá-lo manualmente pela aba **Actions**.

O agendamento do GitHub Actions pode atrasar ou ser desativado por inatividade do repositório. As consultas frequentes podem reduzir a chance de pausa no Supabase, mas projetos gratuitos ainda podem ser pausados e o mecanismo não garante disponibilidade contínua.

## Gmail API sem SMTP

O Render Free bloqueia conexões SMTP de saída. Por isso, o envio usa a Gmail API via HTTPS, que funciona pela porta 443 e não exige mudar de plano. Configure OAuth uma vez:

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto e ative **Gmail API** em **APIs & Services → Library**.
2. Em **Google Auth Platform**, configure a tela de consentimento OAuth. Para uma conta Gmail pessoal, escolha **External**, adicione sua conta como test user e use o escopo `https://www.googleapis.com/auth/gmail.send`.
3. Em **Clients**, crie um cliente OAuth do tipo **Web application**, com o redirect URI `https://developers.google.com/oauthplayground`. Guarde o Client ID e o Client Secret como `GMAIL_CLIENT_ID` e `GMAIL_CLIENT_SECRET`.
4. Abra o [OAuth 2.0 Playground](https://developers.google.com/oauthplayground), clique na engrenagem, habilite **Use your own OAuth credentials**, informe Client ID/Secret, autorize o escopo `https://www.googleapis.com/auth/gmail.send`, troque o código por tokens e copie o **Refresh token** para `GMAIL_REFRESH_TOKEN`. Mantenha esse token em segredo.
5. Configure `GMAIL_USER` com o endereço Gmail que autorizou o acesso.

A API renova o access token automaticamente e envia sem expor o resultado na tela. Se o app OAuth ficar em modo **Testing**, o refresh token de escopos Gmail pode expirar após sete dias; para uso contínuo, publique o app OAuth e siga as etapas de verificação do Google que forem solicitadas.

Para desenvolvimento local, copie `.env.example` para `.env`, preencha os quatro valores Gmail, a URL do Session pooler do Supabase e o certificado raiz em `DB_SSL_CA`. Rode `npm install`, `npm run api` e, em outro terminal, `npm run dev`. O Vite encaminha `/api` à API local.

## Testes

Execute `npm test` para verificar o sorteio sob demanda, inclusive pedidos em ordens diferentes, e confirmar que os pedidos restantes ainda podem ser concluídos sem repetir nomes ou criar pares recíprocos.
