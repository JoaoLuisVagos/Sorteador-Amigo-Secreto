import { randomBytes } from "node:crypto";

const GMAIL_API_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";

function encodeMimeBody(value) {
  return Buffer.from(value, "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
}

function buildRawMessage({ from, to, subject, text, html }) {
  const boundary = `amigo-secreto-${randomBytes(18).toString("hex")}`;
  const encodedSubject = Buffer.from(subject, "utf8").toString("base64");
  const mimeMessage = [
    `From: Amigo secreto <${from}>`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${encodedSubject}?=`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encodeMimeBody(text),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encodeMimeBody(html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return Buffer.from(mimeMessage, "utf8").toString("base64url");
}

export function createGmailSender(environment = process.env, request = fetch) {
  const clientId = environment.GMAIL_CLIENT_ID?.trim();
  const clientSecret = environment.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken = environment.GMAIL_REFRESH_TOKEN?.trim();
  const sender = environment.GMAIL_USER?.trim();

  if (!clientId || !clientSecret || !refreshToken || !sender) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender)) {
    throw new Error("GMAIL_USER precisa ser um endereço de e-mail válido.");
  }

  let cachedToken;
  let tokenExpiresAt = 0;

  async function getAccessToken() {
    if (cachedToken && tokenExpiresAt > Date.now() + 60_000) return cachedToken;

    const response = await request(OAUTH_TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      throw new Error(`Google OAuth token request failed (HTTP ${response.status}).`);
    }

    const token = await response.json();
    if (typeof token.access_token !== "string" || !Number.isFinite(token.expires_in)) {
      throw new Error("Google OAuth returned an invalid access token response.");
    }

    cachedToken = token.access_token;
    tokenExpiresAt = Date.now() + token.expires_in * 1000;
    return cachedToken;
  }

  return {
    getAccessToken,
    async sendMail({ to, subject, text, html }) {
      const accessToken = await getAccessToken();
      const response = await request(GMAIL_API_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          raw: buildRawMessage({ from: sender, to, subject, text, html }),
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!response.ok) {
        throw new Error(`Gmail API send failed (HTTP ${response.status}).`);
      }
    },
  };
}
