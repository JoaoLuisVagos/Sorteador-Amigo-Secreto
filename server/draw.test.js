import test from "node:test";
import assert from "node:assert/strict";
import { createCompletion, escapeHtml, validateParticipants } from "./draw.js";
import { createDatabaseConfig } from "./store.js";

function makeParticipants(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `Pessoa ${index + 1}`,
    email: `pessoa${index + 1}@example.com`,
  }));
}

test("sorteia cada resultado apenas quando a pessoa solicita e sempre permite concluir", () => {
  for (let count = 3; count <= 20; count += 1) {
    const participants = makeParticipants(count);

    for (let round = 0; round < Math.min(count, 5); round += 1) {
      const requestOrder = round % 2 === 0
        ? [...participants.slice(round), ...participants.slice(0, round)]
        : [...participants].reverse();
      const fixedAssignments = [];

      for (const giver of requestOrder) {
        const completion = createCompletion(participants, fixedAssignments);
        const recipientId = completion.get(giver.id);
        assert.ok(recipientId);
        fixedAssignments.push({ giverId: giver.id, recipientId });
      }

      const recipients = fixedAssignments.map(({ recipientId }) => recipientId);
      const byGiver = new Map(fixedAssignments.map(({ giverId, recipientId }) => [giverId, recipientId]));
      assert.equal(new Set(recipients).size, count);
      for (const { giverId, recipientId } of fixedAssignments) {
        assert.notEqual(giverId, recipientId);
        assert.notEqual(byGiver.get(recipientId), giverId);
      }
    }
  }
});

test("valida quantidade, nomes e endereços de e-mail únicos", () => {
  assert.match(validateParticipants(makeParticipants(2)), /entre 3 e 100/);
  assert.match(validateParticipants(makeParticipants(101)), /entre 3 e 100/);

  const duplicatedEmail = makeParticipants(3);
  duplicatedEmail[1].email = duplicatedEmail[0].email.toUpperCase();
  assert.match(validateParticipants(duplicatedEmail), /e-mail diferente/);

  const duplicatedName = makeParticipants(3);
  duplicatedName[1].name = "PESSOA 1";
  assert.match(validateParticipants(duplicatedName), /nomes.*diferentes/);

  const duplicatedAccent = makeParticipants(3);
  duplicatedAccent[0].name = "João";
  duplicatedAccent[1].name = "Joao";
  assert.match(validateParticipants(duplicatedAccent), /nomes.*diferentes/);

  assert.equal(validateParticipants(makeParticipants(3)), null);
});

test("escapa valores inseridos nos e-mails HTML", () => {
  assert.equal(escapeHtml(`<João & "amigos">`), "&lt;João &amp; &quot;amigos&quot;&gt;");
});

test("lê a URL PostgreSQL do Supabase e exige TLS para conexão", () => {
  const configuration = createDatabaseConfig({
    DATABASE_URL: "postgresql://amigo:senha%40forte@db.example.com:5432/amigo_secreto",
    DB_CONNECTION_LIMIT: "3",
  });

  const parsedUrl = new URL(configuration.connectionString);
  assert.equal(parsedUrl.hostname, "db.example.com");
  assert.equal(parsedUrl.port, "5432");
  assert.equal(parsedUrl.username, "amigo");
  assert.equal(parsedUrl.password, "senha%40forte");
  assert.equal(parsedUrl.pathname, "/amigo_secreto");
  assert.equal(parsedUrl.searchParams.get("sslmode"), "require");
  assert.equal(configuration.max, 3);
  assert.throws(
    () => createDatabaseConfig({ DATABASE_URL: "mysql://amigo:senha@db.example.com/app" }),
    /postgres:\/\//,
  );
  assert.throws(
    () => createDatabaseConfig({
      DATABASE_URL: "postgres://amigo:senha@db.example.com/app?sslmode=disable",
    }),
    /sslmode=require/,
  );
});
