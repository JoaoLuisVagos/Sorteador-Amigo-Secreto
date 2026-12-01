import { randomInt } from "node:crypto";

const forbiddenNamePairs = [["Guilherme Baldo", "Andressa"]];
const requiredNamePairs = [["Andressa", "João"]];

function shuffled(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const otherIndex = randomInt(index + 1);
    [result[index], result[otherIndex]] = [result[otherIndex], result[index]];
  }
  return result;
}

export function createCompletion(participants, fixedAssignments = []) {
  if (participants.length < 3 || participants.length > 100) {
    throw new Error("O sorteio precisa ter entre 3 e 100 participantes.");
  }

  const ids = new Set(participants.map(({ id }) => id));
  const forbiddenAssignments = new Set(
    forbiddenNamePairs.flatMap(([giverName, recipientName]) => {
      const giver = participants.find(({ name }) => normalizeName(name) === normalizeName(giverName));
      const recipient = participants.find(({ name }) => normalizeName(name) === normalizeName(recipientName));
      return giver && recipient ? [`${giver.id}:${recipient.id}`] : [];
    }),
  );
  const assignments = new Map();
  const recipients = new Set();

  for (const { giverId, recipientId } of fixedAssignments) {
    if (!ids.has(giverId) || !ids.has(recipientId) || giverId === recipientId) {
      throw new Error("A lista de sorteios existentes é inválida.");
    }
    if (assignments.has(giverId) || recipients.has(recipientId)) {
      throw new Error("A lista de sorteios existentes contém nomes repetidos.");
    }
    if (forbiddenAssignments.has(`${giverId}:${recipientId}`)) {
      throw new Error("A lista de sorteios existentes contém uma atribuição inválida.");
    }
    assignments.set(giverId, recipientId);
    recipients.add(recipientId);
  }

  for (const [giverName, recipientName] of requiredNamePairs) {
    const giver = participants.find(({ name }) => normalizeName(name) === normalizeName(giverName));
    const recipient = participants.find(({ name }) => normalizeName(name) === normalizeName(recipientName));
    if (!giver || !recipient) continue;

    const existingRecipient = assignments.get(giver.id);
    const existingGiver = [...assignments].find(([, assignedRecipient]) =>
      assignedRecipient === recipient.id)?.[0];
    if ((existingRecipient !== undefined && existingRecipient !== recipient.id)
        || (existingGiver !== undefined && existingGiver !== giver.id)) {
      throw new Error("A lista de sorteios existentes é incompatível com as regras.");
    }

    assignments.set(giver.id, recipient.id);
    recipients.add(recipient.id);
  }

  for (const [giverId, recipientId] of assignments) {
    if (assignments.get(recipientId) === giverId) {
      throw new Error("A lista de sorteios existentes contém um par recíproco.");
    }
  }

  function search() {
    if (assignments.size === participants.length) return new Map(assignments);

    let nextGiver = null;
    let nextOptions = null;

    for (const giver of participants) {
      if (assignments.has(giver.id)) continue;
      const options = shuffled(participants.filter((recipient) =>
        !recipients.has(recipient.id)
        && recipient.id !== giver.id
        && !forbiddenAssignments.has(`${giver.id}:${recipient.id}`)
        && assignments.get(recipient.id) !== giver.id,
      ));

      if (options.length === 0) return null;
      if (nextOptions === null || options.length < nextOptions.length) {
        nextGiver = giver;
        nextOptions = options;
      }
    }

    for (const recipient of nextOptions) {
      assignments.set(nextGiver.id, recipient.id);
      recipients.add(recipient.id);

      const result = search();
      if (result) return result;

      assignments.delete(nextGiver.id);
      recipients.delete(recipient.id);
    }

    return null;
  }

  const result = search();
  if (!result) {
    throw new Error("Não existe uma continuação válida para os nomes restantes.");
  }
  return result;
}

export function normalizeName(value) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function validateParticipants(input) {
  if (!Array.isArray(input) || input.length < 3 || input.length > 100) {
    return "Adicione entre 3 e 100 participantes para fazer o sorteio.";
  }

  const emails = new Set();
  const names = new Set();

  for (const participant of input) {
    if (!participant || typeof participant.name !== "string" || typeof participant.email !== "string") {
      return "Cada participante precisa ter nome e e-mail.";
    }

    const name = participant.name.trim();
    const email = participant.email.trim();
    if (name.length < 2 || name.length > 80) {
      return "Os nomes devem ter entre 2 e 80 caracteres.";
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return `O e-mail de ${name} não é válido.`;
    }

    const normalizedEmail = email.toLowerCase();
    const normalizedName = normalizeName(name);
    if (emails.has(normalizedEmail)) {
      return "Cada participante precisa ter um e-mail diferente.";
    }
    if (names.has(normalizedName)) {
      return "Os nomes dos participantes também precisam ser diferentes.";
    }

    emails.add(normalizedEmail);
    names.add(normalizedName);
  }

  return null;
}

export function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}
