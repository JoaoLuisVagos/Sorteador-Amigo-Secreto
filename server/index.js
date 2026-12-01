import "dotenv/config";
import express from "express";
import nodemailer from "nodemailer";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStore } from "./store.js";

const app = express();
const port = Number(process.env.PORT) || 3001;
const store = await createStore();
const projectDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webDirectory = resolve(projectDirectory, "dist");

app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));

function smtpConfiguration() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM?.trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 587;
  if (!host || !user || !pass || !from) return null;

  return {
    from,
    transporter: nodemailer.createTransport({
      host,
      port: smtpPort,
      secure: process.env.SMTP_SECURE === "true" || smtpPort === 465,
      auth: { user, pass },
      connectionTimeout: 15000,
      greetingTimeout: 10000,
      socketTimeout: 30000,
      disableFileAccess: true,
      disableUrlAccess: true,
    }),
  };
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function emailContent(participantName, assignedName) {
  const safeParticipant = escapeHtml(participantName);
  const safeAssigned = escapeHtml(assignedName);
  return {
    subject: "Seu amigo secreto foi sorteado",
    text: `Olá, ${participantName}!\n\nNo amigo secreto, você tirou ${assignedName}.\n\nGuarde o nome em segredo e prepare a surpresa.`,
    html: `<!doctype html>
      <html lang="pt-BR">
        <body style="margin:0;padding:36px 16px;background:#f6f5f0;font-family:Arial,sans-serif;color:#242923">
          <main style="max-width:500px;margin:0 auto;padding:32px;background:#fffefa;border:1px solid #e8e7e0;border-radius:14px">
            <p style="margin:0 0 18px;color:#77846f;font-size:12px;font-weight:bold;letter-spacing:1px">AMIGO SECRETO</p>
            <h1 style="margin:0 0 12px;font-size:25px">Olá, ${safeParticipant}.</h1>
            <p style="margin:0;color:#656a62;font-size:15px;line-height:1.6">Seu amigo secreto é:</p>
            <p style="margin:22px 0;padding:18px;border-radius:9px;background:#eef1eb;color:#34493a;font-size:22px;font-weight:bold">${safeAssigned}</p>
            <p style="margin:0;color:#656a62;font-size:14px;line-height:1.6">Guarde o nome em segredo e prepare a surpresa.</p>
          </main>
        </body>
      </html>`,
  };
}

function validEmail(value) {
  return typeof value === "string"
    && value.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

app.get("/api/health", async (_request, response) => {
  try {
    await store.healthCheck();
    response.json({ status: "ok" });
  } catch (error) {
    console.error("Database health check failed:", error.message);
    response.status(503).json({ status: "unavailable" });
  }
});

app.get("/api/participants", async (_request, response) => {
  try {
    const participants = await store.getPublicParticipants();
    response.json({
      participants,
      counts: {
        total: participants.length,
        drawn: participants.filter(({ status }) => status === "drawn").length,
        sending: participants.filter(({ status }) => status === "sending").length,
        pending: participants.filter(({ status }) => status === "pending").length,
      },
    });
  } catch (error) {
    console.error("Could not load participants:", error.message);
    response.status(503).json({ error: "Não foi possível carregar a lista. Tente novamente." });
  }
});

app.post("/api/participants/:id/draw", async (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return response.status(400).json({ error: "Participante inválido." });
  }

  const email = typeof request.body?.email === "string" ? request.body.email.trim() : "";
  if (!validEmail(email)) {
    return response.status(400).json({ error: "Digite um e-mail válido para este participante." });
  }

  const configuration = smtpConfiguration();
  if (!configuration) {
    return response.status(503).json({
      error: "Configure o servidor SMTP antes de enviar os resultados.",
    });
  }

  try {
    await configuration.transporter.verify();
  } catch (error) {
    console.error("SMTP verification failed:", error.message);
    return response.status(502).json({
      error: "Não foi possível conectar ao servidor de e-mail. Revise as configurações SMTP.",
    });
  }

  let claim;
  try {
    claim = await store.claimDraw(id, email);
    if (claim.error) return response.status(claim.statusCode).json({ error: claim.error });

    await configuration.transporter.sendMail({
      from: configuration.from,
      to: email,
      ...emailContent(claim.participant.name, claim.recipientName),
    });
    await store.markDrawn(id);
    return response.json({ participantId: id, status: "drawn" });
  } catch (error) {
    console.error(`Result delivery failed for participant ${id}:`, error.message);
    if (claim?.participant) {
      try {
        await store.releaseDraw(id);
      } catch (releaseError) {
        console.error(`Could not release participant ${id}:`, releaseError.message);
      }
    }
    return response.status(502).json({
      error: "O resultado não foi confirmado como enviado. Corrija a configuração ou o e-mail e tente novamente.",
    });
  }
});

app.use((error, _request, response, _next) => {
  if (error instanceof SyntaxError && "body" in error) {
    return response.status(400).json({ error: "O conteúdo enviado não é um JSON válido." });
  }
  if (error.type === "entity.too.large") {
    return response.status(413).json({ error: "O pedido ultrapassa o limite permitido." });
  }
  console.error("Request failed:", error.message);
  return response.status(500).json({ error: "Ocorreu um erro interno ao processar o pedido." });
});

app.use(express.static(webDirectory));
app.use((_request, response) => response.sendFile("index.html", { root: webDirectory }));

const server = app.listen(port, () => {
  console.log(`Amigo secreto disponível na porta ${port}.`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(async () => {
      await store.close();
      process.exit(0);
    });
  });
}
