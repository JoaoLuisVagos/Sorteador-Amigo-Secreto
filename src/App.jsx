import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  CircleHelp,
  Gift,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

async function requestJson(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "Não foi possível concluir o pedido.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function App() {
  const [participants, setParticipants] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [drawError, setDrawError] = useState("");
  const [sentMessage, setSentMessage] = useState("");

  const drawnCount = participants.filter(({ status }) => status === "drawn").length;
  const pendingCount = participants.filter(({ status }) => status === "pending").length;
  const sendingCount = participants.filter(({ status }) => status === "sending").length;
  const selectedPerson = participants.find(({ id }) => String(id) === selectedId);
  const progress = participants.length ? (drawnCount / participants.length) * 100 : 0;
  const pendingPeople = participants.filter(({ status }) => status === "pending");

  async function loadParticipants() {
    try {
      const result = await requestJson("/api/participants");
      setParticipants(result.participants);
      setSelectedId((current) => {
        const currentPerson = result.participants.find(
          ({ id, status }) => String(id) === current && status === "pending",
        );
        return String(currentPerson?.id ?? result.participants.find(({ status }) => status === "pending")?.id ?? "");
      });
      setConnectionError("");
      setLoaded(true);
    } catch (error) {
      setConnectionError(error.message);
      throw error;
    }
  }

  useEffect(() => {
    loadParticipants().catch((error) => setDrawError(error.message));
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      loadParticipants().catch(() => {});
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    setEmail(selectedPerson?.email || "");
    setDrawError("");
  }, [selectedId]);

  async function sendResult(event) {
    event.preventDefault();
    if (!selectedPerson) return;
    setLoading(true);
    setDrawError("");
    setSentMessage("");

    try {
      await requestJson(`/api/participants/${selectedPerson.id}/draw`, {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      const sentTo = selectedPerson.name;
      await loadParticipants();
      setSentMessage(`Resultado enviado para ${sentTo}.`);
    } catch (error) {
      setDrawError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#inicio" aria-label="Entre nós, início">
          <span className="brand-mark" aria-hidden="true"><Gift size={19} strokeWidth={2.2} /></span>
          <span>entre nós</span>
        </a>
        <div className="topbar-right">
          <span className="season-label"><span className="season-dot" /> SORTEIO EM ANDAMENTO</span>
          <a className="help-link" href="#regras"><CircleHelp size={16} /><span>Regras</span></a>
        </div>
      </header>

      <main id="inicio">
        <section className="intro">
          <div className="intro-copy">
            <p className="eyebrow"><Sparkles size={14} /> AMIGO SECRETO, SEM COMPLICAÇÃO</p>
            <h1>Um nome para<br /><span>guardar segredo.</span></h1>
            <p className="intro-description">
              Envie cada resultado no momento certo. A lista acompanha quem já recebeu o nome e quem ainda espera.
            </p>
          </div>
          <div className="intro-stamp" aria-hidden="true">
            <span>BOAS</span><Gift size={25} strokeWidth={1.6} /><span>SURPRESAS</span>
          </div>
        </section>

        <div className="workspace">
          <section className="panel send-panel" aria-labelledby="send-heading">
            <div className="panel-heading">
              <div>
                <p className="step-label">SEU SORTEIO <span>·</span> RESULTADO PRIVADO</p>
                <h2 id="send-heading">Descubra quem você tirou</h2>
                <p className="panel-subtitle">Escolha seu nome, informe seu e-mail e receba o resultado na hora.</p>
              </div>
              <div className="participant-count" aria-label={`${participants.length} participantes`}>
                <Users size={17} /><span>{String(participants.length).padStart(2, "0")}</span>
              </div>
            </div>

            {pendingPeople.length > 0 || sendingCount > 0 ? (
              <form className="draw-form" onSubmit={sendResult}>
                <label className="field" htmlFor="participant">
                  <span>Seu nome</span>
                  <select
                    id="participant"
                    onChange={(event) => {
                      setSelectedId(event.target.value);
                      setDrawError("");
                      setSentMessage("");
                    }}
                    value={selectedId}
                    required={pendingPeople.length > 0}
                    disabled={pendingPeople.length === 0}
                  >
                    <option value="" disabled>Escolha seu nome</option>
                    {pendingPeople.map((person) => (
                      <option key={person.id} value={person.id}>{person.name}</option>
                    ))}
                  </select>
                </label>
                <label className="field" htmlFor="participant-email">
                  <span>Seu e-mail</span>
                  <input
                    autoComplete="email"
                    id="participant-email"
                    maxLength={254}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nome@email.com"
                    spellCheck="false"
                    type="email"
                    value={email}
                    required={pendingPeople.length > 0}
                    disabled={pendingPeople.length === 0}
                  />
                </label>
                <button className="draw-button" type="submit" disabled={loading || pendingPeople.length === 0 || !email.trim()}>
                  {loading || pendingPeople.length === 0 ? <span className="spinner" /> : <Mail size={17} />}
                  {loading ? "Enviando seu resultado..." : pendingPeople.length === 0 ? "Enviando resultado..." : "Receber meu sorteio"}
                  {!loading && pendingPeople.length > 0 && <ArrowRight size={16} />}
                </button>
                {pendingPeople.length === 0 && <p className="form-message sending-message" role="status">Um participante está recebendo o resultado. Aguarde um instante.</p>}
                {drawError && <p className="form-message error-message" role="alert">{drawError}</p>}
                {sentMessage && <p className="form-message success-message" role="status"><Check size={15} />{sentMessage}</p>}
              </form>
            ) : drawnCount === participants.length && participants.length > 0 ? (
              <div className="all-drawn-state" role="status">
                <span><Check size={22} /></span>
                <h3>Todos receberam o resultado.</h3>
                <p>O sorteio está completo. Cada pessoa recebeu um e-mail privado.</p>
              </div>
            ) : (
              <div className="all-drawn-state" role="status">
                <span><Mail size={21} /></span>
                <h3>{loaded ? "Lista indisponível." : "Carregando participantes..."}</h3>
                <p>{connectionError || "Estamos conectando ao sorteio."}</p>
              </div>
            )}

            {connectionError && loaded && <p className="form-message error-message" role="alert">{connectionError}</p>}
            <div className="privacy-note">
              <ShieldCheck size={17} />
              <span>Os resultados ficam no servidor e não aparecem nesta tela.</span>
            </div>
          </section>

          <aside className="status-card" aria-labelledby="status-heading">
            <div className="status-header">
              <div>
                <p className="step-label">ACOMPANHAMENTO</p>
                <h2 id="status-heading">Participantes</h2>
              </div>
              <span className="status-total">{drawnCount}<i> / {participants.length}</i></span>
            </div>
            <div className="status-progress" role="progressbar" aria-label="Resultados enviados" aria-valuemin={0} aria-valuemax={participants.length} aria-valuenow={drawnCount}>
              <span style={{ width: `${progress}%` }} />
            </div>
            <p className="status-summary">
              {drawnCount} {drawnCount === 1 ? "resultado enviado" : "resultados enviados"}
              {sendingCount > 0 && ` · ${sendingCount} enviando`}
              {pendingCount > 0 && ` · ${pendingCount} aguardando`}
            </p>
            <ul className="participant-status-list" aria-label="Status do sorteio por participante">
              {participants.map((person) => {
                const hasDrawn = person.status === "drawn";
                return (
                  <li className={`status-row ${hasDrawn ? "is-drawn" : person.status === "sending" ? "is-sending" : "is-pending"}`} key={person.id}>
                    <span className="status-indicator" aria-hidden="true">
                      {hasDrawn ? <Check size={12} /> : person.status === "sending" ? <span className="sending-dot" /> : <span />}
                    </span>
                    <span className="status-name">{person.name}</span>
                    <span className="status-label">{hasDrawn ? "Enviado" : person.status === "sending" ? "Enviando" : "Pendente"}</span>
                  </li>
                );
              })}
            </ul>
            <p className="refresh-note"><span className="live-dot" /> Atualizado automaticamente</p>
          </aside>
        </div>

        <section className="rules-card" id="regras">
          <div className="rules-heading">
            <span className="rules-icon"><Sparkles size={16} /></span>
            <h3>O sorteio respeita três regras</h3>
          </div>
          <div className="rules-list">
            <span><Check size={14} /> Ninguém tira o próprio nome</span>
            <span><Check size={14} /> Cada nome é sorteado uma única vez</span>
            <span><Check size={14} /> Ninguém tira quem tirou seu nome</span>
          </div>
        </section>

        <footer className="page-footer">
          <span>Feito para compartilhar a surpresa.</span>
          <span className="footer-note"><ShieldCheck size={14} /> Resultados privados por e-mail</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
