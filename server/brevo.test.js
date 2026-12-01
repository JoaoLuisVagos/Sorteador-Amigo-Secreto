import test from "node:test";
import assert from "node:assert/strict";
import { createBrevoSender } from "./brevo.js";

const credentials = {
  BREVO_API_KEY: "test-api-key",
  BREVO_SENDER_EMAIL: "sender@example.com",
  BREVO_SENDER_NAME: "Amigo secreto",
};

test("envia e-mail transacional pela API HTTPS da Brevo", async () => {
  let capturedRequest;
  const sender = createBrevoSender(credentials, async (url, options) => {
    capturedRequest = { url, options };
    return { ok: true, status: 201 };
  });

  await sender.sendMail({
    to: "participant@example.com",
    subject: "Seu sorteio",
    text: "Você tirou João.",
    html: "<p>Você tirou João.</p>",
  });

  assert.equal(capturedRequest.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(capturedRequest.options.method, "POST");
  assert.equal(capturedRequest.options.headers["api-key"], "test-api-key");
  assert.equal(capturedRequest.options.headers["content-type"], "application/json");
  assert.deepEqual(JSON.parse(capturedRequest.options.body), {
    sender: { name: "Amigo secreto", email: "sender@example.com" },
    to: [{ email: "participant@example.com" }],
    subject: "Seu sorteio",
    textContent: "Você tirou João.",
    htmlContent: "<p>Você tirou João.</p>",
  });
});

test("retorna erro explícito quando a Brevo recusa o envio", async () => {
  const sender = createBrevoSender(credentials, async () => ({
    ok: false,
    status: 401,
  }));
  await assert.rejects(
    sender.sendMail({
      to: "participant@example.com",
      subject: "Seu sorteio",
      text: "Resultado",
      html: "<p>Resultado</p>",
    }),
    /HTTP 401/,
  );
});

test("não cria remetente sem as credenciais obrigatórias", () => {
  assert.equal(createBrevoSender({ BREVO_SENDER_EMAIL: "sender@example.com" }), null);
});

test("rejeita endereço de remetente inválido", () => {
  assert.throws(
    () => createBrevoSender({ BREVO_API_KEY: "key", BREVO_SENDER_EMAIL: "inválido" }),
    /BREVO_SENDER_EMAIL/,
  );
});
