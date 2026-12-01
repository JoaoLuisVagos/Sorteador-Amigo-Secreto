import test from "node:test";
import assert from "node:assert/strict";
import { createCompletion, escapeHtml, validateParticipants } from "./draw.js";
import { createDatabaseConfig, seedNames } from "./store.js";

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

test("mantém as combinações especiais em sorteios parciais", () => {
  const participants = seedNames.map((name, index) => ({ id: index + 1, name }));

  for (const requestOrder of [
    [...participants],
    [...participants].reverse(),
    [...participants.slice(5), ...participants.slice(0, 5)],
  ]) {
    const fixedAssignments = [];
    for (const giver of requestOrder) {
      const completion = createCompletion(participants, fixedAssignments);
      const recipientId = completion.get(giver.id);
      if (giver.name === "Andressa") assert.equal(recipientId, 8);
      if (giver.name === "Guilherme Baldo") assert.notEqual(recipientId, 10);
      fixedAssignments.push({ giverId: giver.id, recipientId });
    }
  }

  assert.throws(
    () => createCompletion(participants, [{ giverId: 10, recipientId: 11 }]),
    /incompatível/,
  );
  assert.throws(
    () => createCompletion(participants, [{ giverId: 1, recipientId: 8 }]),
    /incompatível/,
  );
});

test("executa cem sorteios completos com o grupo cadastrado", () => {
  const participants = seedNames.map((name, index) => ({ id: index + 1, name }));

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const assignments = createCompletion(participants);
    const recipients = [...assignments.values()];
    const giverByRecipient = new Map(
      [...assignments].map(([giverId, recipientId]) => [recipientId, giverId]),
    );

    assert.equal(assignments.size, participants.length);
    assert.equal(new Set(recipients).size, participants.length);
    const idByName = new Map(participants.map(({ id, name }) => [name, id]));
    assert.equal(assignments.get(idByName.get("Andressa")), idByName.get("João"));
    assert.notEqual(assignments.get(idByName.get("Guilherme Baldo")), idByName.get("Andressa"));
    for (const [giverId, recipientId] of assignments) {
      assert.notEqual(giverId, recipientId);
      assert.notEqual(giverByRecipient.get(giverId), giverId);
    }
  }
});

test("a lista inicial usa a grafia Luis", () => {
  assert.ok(seedNames.includes("Luis"));
  assert.ok(!seedNames.includes("Luiz"));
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

test("configura TLS do PostgreSQL com validação do certificado Supabase", () => {
  const configuration = createDatabaseConfig({
    DATABASE_URL: "postgresql://amigo:senha%40forte@db.example.com:5432/amigo_secreto?sslmode=disable",
    DB_SSL_CA: "-----BEGIN CERTIFICATE-----\ncertificado\n-----END CERTIFICATE-----",
    DB_CONNECTION_LIMIT: "3",
  });

  const parsedUrl = new URL(configuration.connectionString);
  assert.equal(parsedUrl.hostname, "db.example.com");
  assert.equal(parsedUrl.port, "5432");
  assert.equal(parsedUrl.username, "amigo");
  assert.equal(parsedUrl.password, "senha%40forte");
  assert.equal(parsedUrl.pathname, "/amigo_secreto");
  assert.equal(parsedUrl.searchParams.has("sslmode"), false);
  assert.equal(configuration.ssl.ca, "-----BEGIN CERTIFICATE-----\ncertificado\n-----END CERTIFICATE-----");
  assert.equal(configuration.ssl.rejectUnauthorized, true);
  assert.equal(configuration.max, 3);
  assert.throws(
    () => createDatabaseConfig({ DATABASE_URL: "mysql://amigo:senha@db.example.com/app" }),
    /postgres:\/\//,
  );
  assert.throws(
    () => createDatabaseConfig({
      DATABASE_URL: "postgres://amigo:senha@db.example.com/app",
    }),
    /DB_SSL_CA/,
  );
});
