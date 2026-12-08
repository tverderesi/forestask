import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createProgressClient } from "../src/features/PrivateProgressTrial/client";
import { PrivateProgressTrial } from "../src/features/PrivateProgressTrial/PrivateProgressTrial";

const accounts = ["alice", "otherAlice", "bob", "expired"] as const;
type Account = typeof accounts[number];
const tokens = (window as Window & {
  forestaskFixtureTokens?: Partial<Record<Account, string>>;
}).forestaskFixtureTokens;
const key = "forestask-fixture-account";

function Fixture() {
  const [account, setAccount] = useState(() => accounts.find(
    (candidate) => sessionStorage.getItem(key) === candidate,
  ));
  const [home, setHome] = useState(() => location.hash === "#home");
  useEffect(() => {
    const navigate = () => setHome(location.hash === "#home");
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const token = account && tokens?.[account];
  const client = useMemo(() => token ? createProgressClient(token) : null, [token]);

  function select(next?: Account) {
    if (next) sessionStorage.setItem(key, next);
    else sessionStorage.removeItem(key);
    setAccount(next);
  }

  return <>
    <nav aria-label="Fixture views">
      <a href="#home">Fixture home</a>{" "}
      <a href="#progress">Fixture progress</a>
    </nav>
    <fieldset>
      <legend>Synthetic accounts only</legend>
      {accounts.filter((candidate) => tokens?.[candidate]).map((candidate) => (
        <button key={candidate} type="button" onClick={() => select(candidate)}>
          Sign in: {candidate}
        </button>
      ))}
      {account && <button type="button" onClick={() => select()}>Sign out</button>}
    </fieldset>
    {home ? <h1>Fixture home</h1> : <PrivateProgressTrial client={client} />}
  </>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
