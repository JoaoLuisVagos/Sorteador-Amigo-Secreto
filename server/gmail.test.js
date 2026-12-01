import test from "node:test";
import assert from "node:assert/strict";
import { createGmailSender } from "./gmail.js";

const credentials = {
  GMAIL_USER: "sender@example.com",
  GMAIL_CLIENT_ID: "client-id",
  GMAIL_CLIENT_SECRET: "client-secret",
  GMAIL_REFRESH_TOKEN: "refresh-token",
};

test("obtém OAuth uma vez e envia e-mail pela Gmail API", async () => {
  const requests = [];
  const sender = createGmailSender(credentials, async (url, options) => {
    requests.push({ url, options });
    if (url === "https://oauth2.googleapis.com/token") {
      return {
        ok: true,
        json: async () => ({ access_token: "access-token", expires_in: 3600 }),
      };
    }
    return { ok: true, status: 200 };
  });

  await sender.getAccessToken();
  await sender.sendMail({
    to: "participant@example.com",
    subject: "Seu sorteio",
    text: "Você tirou João.",
    html: "<p>Você tirou João.</p>",
  });

  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, "https://oauth2.googleapis.com/token");
  assert.match(requests[0].options.body.toString(), /grant_type=refresh_token/);
  assert.equal(requests[1].url, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
  assert.equal(requests[1].options.headers.authorization, "Bearer access-token");

  const raw = JSON.parse(requests[1].options.body).raw;
  assert.match(raw, /^[A-Za-z0-9_-]+$/);
  const mimeMessage = Buffer.from(raw, "base64url").toString("utf8");
  assert.match(mimeMessage, /From: Amigo secreto <sender@example\.com>/);
  assert.match(mimeMessage, /To: participant@example\.com/);
  assert.match(mimeMessage, /multipart\/alternative/);
  assert.match(mimeMessage, /Content-Type: text\/html; charset=UTF-8/);
});

test("retorna erro explícito quando o Google recusa o token", async () => {
  const sender = createGmailSender(credentials, async () => ({
    ok: false,
    status: 400,
  }));
  await assert.rejects(sender.getAccessToken(), /HTTP 400/);
});

test("não cria remetente Gmail sem as credenciais OAuth completas", () => {
  assert.equal(createGmailSender({ GMAIL_USER: credentials.GMAIL_USER }), null);
});
