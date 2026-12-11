import { useState } from "react";
import { createRoot } from "react-dom/client";
import { fixtureLabels } from "../src/features/private_progress_fixture/fixture-labels";
import { ProgressFixturePage } from "../src/features/private_progress_fixture/pages/ProgressFixturePage";
import { createLocalProgressFixture, type FictionalStudent } from "./private-progress-transport";
import "./enrollment-fixture.css";

type Connection = ReturnType<ReturnType<typeof createLocalProgressFixture>["connect"]>;

function LocalFixture() {
  const [transport] = useState(createLocalProgressFixture);
  const [language, setLanguage] = useState<keyof typeof fixtureLabels>("en");
  const [session, setSession] = useState<(Connection & { student: FictionalStudent; generation: number })>();
  const labels = fixtureLabels[language];

  function connect(student: FictionalStudent) {
    session?.expire();
    setSession({ ...transport.connect(student), student, generation: (session?.generation ?? 0) + 1 });
  }

  function expire() {
    if (!session) return;
    session.expire();
    setSession({ ...session, generation: session.generation + 1 });
  }

  return (
    <main lang={language}>
      <h1>{labels.heading}</h1>
      <label>{labels.language}{" "}
        <select value={language} onChange={(event) => {
          const value = event.currentTarget.value;
          if (value === "en" || value === "pt-BR" || value === "es") setLanguage(value);
        }}>
          <option value="en">English</option>
          <option value="pt-BR">Português (Brasil)</option>
          <option value="es">Español</option>
        </select>
      </label>
      <div>
        <button type="button" onClick={() => connect("a")}>{labels.studentA}</button>
        <button type="button" onClick={() => connect("b")}>{labels.studentB}</button>
        <button type="button" onClick={() => session && connect(session.student)} disabled={!session}>{labels.reconnect}</button>
        <button type="button" onClick={expire} disabled={!session}>{labels.expire}</button>
      </div>
      {session && <ProgressFixturePage session={session} labels={labels} />}
    </main>
  );
}

// Dev loopback only. This HTML is not a Vite build entry or router destination.
if (import.meta.env.DEV && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
  const mount = document.getElementById("root");
  if (mount) createRoot(mount).render(<LocalFixture />);
}
