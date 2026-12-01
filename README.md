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
3. No painel do serviço, preencha os valores secretos solicitados: `DATABASE_URL`, `DB_SSL_CA`, `SMTP_USER`, `SMTP_PASS` e `SMTP_FROM`. O Render fornece `PORT` automaticamente.
4. Aguarde o deploy ficar **Live** e teste `/api/health`. Compartilhe a URL pública do serviço com os participantes.

O serviço está configurado no plano pago `starter`, pois o plano gratuito do Render suspende serviços web após 15 minutos sem tráfego e leva cerca de um minuto para voltar. Assim, não use o plano gratuito se o sorteador precisar ficar disponível continuamente.

### Verificação periódica de saúde

O workflow `.github/workflows/keepalive.yml` consulta `GET /api/health` a cada 10 minutos. Esse endpoint verifica o PostgreSQL com `SELECT 1`, então uma chamada bem-sucedida também gera atividade no banco. Para ativar o workflow, no GitHub abra **Settings → Secrets and variables → Actions → Variables**, crie a variável `RENDER_HEALTH_URL` com a URL pública completa, por exemplo `https://amigo-secreto.onrender.com/api/health`, e deixe o workflow na branch padrão do repositório. Também é possível executá-lo manualmente pela aba **Actions**.

O agendamento do GitHub Actions pode atrasar ou ser desativado por inatividade do repositório; ele não é uma garantia de disponibilidade nem substitui um plano pago. O Supabase pode decidir pausar projetos gratuitos mesmo com atividade automatizada. Para disponibilidade confiável, mantenha o Render no plano `starter` e escolha um plano Supabase sem pausa automática.

## Variáveis de ambiente

O Blueprint e o `.env.example` usam o SMTP do Gmail: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587` e `SMTP_SECURE=false` (STARTTLS). Em `SMTP_USER`, informe o endereço Gmail completo. Em `SMTP_PASS`, use uma senha de app do Google — não a senha normal da conta. Para criar uma, ative a verificação em duas etapas na Conta Google e gere uma senha de app em [Segurança da Conta Google](https://myaccount.google.com/apppasswords); essa opção pode não aparecer em contas gerenciadas pelo Workspace ou com certas políticas de segurança. Defina `SMTP_FROM` com o endereço Gmail autenticado, por exemplo `Amigo secreto <seuusuario@gmail.com>`.

No Render, mantenha `SMTP_HOST`, `SMTP_PORT` e `SMTP_SECURE` com os valores acima e preencha `SMTP_USER`, `SMTP_PASS` e `SMTP_FROM` em **Environment**.

Para desenvolvimento local, copie `.env.example` para `.env`, informe a URL do Session pooler do Supabase, o certificado raiz em `DB_SSL_CA` e as credenciais SMTP. Rode `npm install`, `npm run api` e, em outro terminal, `npm run dev`. O Vite encaminha `/api` à API local.

## Testes

Execute `npm test` para verificar o sorteio sob demanda, inclusive pedidos em ordens diferentes, e confirmar que os pedidos restantes ainda podem ser concluídos sem repetir nomes ou criar pares recíprocos.
