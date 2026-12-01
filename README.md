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
3. No painel do serviço, preencha `DATABASE_URL`, `DB_SSL_CA`, `BREVO_API_KEY` e `BREVO_SENDER_EMAIL`. `BREVO_SENDER_NAME` já vem como `Amigo secreto`; o Render fornece `PORT` automaticamente.
4. Aguarde o deploy ficar **Live** e teste `/api/health`. Compartilhe a URL pública do serviço com os participantes.

O Blueprint usa o plano gratuito do Render. Serviços Free podem dormir após 15 minutos sem tráfego e demorar cerca de um minuto para despertar; a primeira visita após esse período pode esperar. O workflow de health check tenta manter a API ativa, mas o agendamento gratuito não garante disponibilidade contínua.

### Verificação periódica de saúde

O workflow `.github/workflows/keepalive.yml` consulta `GET /api/health` a cada 10 minutos. Esse endpoint verifica o PostgreSQL com `SELECT 1`, então uma chamada bem-sucedida também gera atividade no banco. Para ativar o workflow, no GitHub abra **Settings → Secrets and variables → Actions → Variables**, crie a variável `RENDER_HEALTH_URL` com a URL pública completa, por exemplo `https://amigo-secreto.onrender.com/api/health`, e deixe o workflow na branch padrão do repositório. Também é possível executá-lo manualmente pela aba **Actions**.

O agendamento do GitHub Actions pode atrasar ou ser desativado por inatividade do repositório. As consultas frequentes podem reduzir a chance de pausa no Supabase, mas projetos gratuitos ainda podem ser pausados e o mecanismo não garante disponibilidade contínua.

## Envio de e-mail gratuito pela Brevo

O Render Free bloqueia conexões SMTP de saída. O projeto envia por HTTPS à API transacional da Brevo, na porta 443, sem precisar de OAuth nem de SMTP. O plano gratuito da Brevo informa limite de 300 envios por dia. Consulte [os limites atuais do plano Free](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan).

1. Crie uma conta na [Brevo](https://www.brevo.com/), confirme-a e verifique um remetente/endereço ou domínio autorizado no painel.
2. Em **Settings → SMTP & API → API Keys**, crie uma API key (não é a senha SMTP).
3. No Render, configure `BREVO_API_KEY` com essa chave e `BREVO_SENDER_EMAIL` com o endereço verificado na Brevo. `BREVO_SENDER_NAME` é opcional e por padrão aparece como “Amigo secreto”.

Para desenvolvimento local, copie `.env.example` para `.env`, preencha os valores da Brevo, a URL do Session pooler do Supabase e o certificado raiz em `DB_SSL_CA`. Rode `npm install`, `npm run api` e, em outro terminal, `npm run dev`. O Vite encaminha `/api` à API local.

## Testes

Execute `npm test` para verificar o sorteio sob demanda, inclusive pedidos em ordens diferentes, e confirmar que os pedidos restantes ainda podem ser concluídos sem repetir nomes ou criar pares recíprocos.
