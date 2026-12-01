const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";

export function createBrevoSender(environment = process.env, request = fetch) {
  const apiKey = environment.BREVO_API_KEY?.trim();
  const senderEmail = environment.BREVO_SENDER_EMAIL?.trim();
  const senderName = environment.BREVO_SENDER_NAME?.trim() || "Amigo secreto";

  if (!apiKey || !senderEmail) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
    throw new Error("BREVO_SENDER_EMAIL precisa ser um endereço de e-mail válido.");
  }

  return {
    async sendMail({ to, subject, text, html }) {
      const response = await request(BREVO_SEND_URL, {
        method: "POST",
        headers: {
          accept: "application/json",
          "api-key": apiKey,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: to }],
          subject,
          textContent: text,
          htmlContent: html,
        }),
        signal: AbortSignal.timeout(20_000),
      });

      if (!response.ok) {
        throw new Error(`Brevo email API failed (HTTP ${response.status}).`);
      }
    },
  };
}
