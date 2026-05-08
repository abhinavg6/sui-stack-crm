import { Routes, Route, Link, Navigate } from "react-router-dom";
import { ConnectButton, useCurrentAccount } from "@mysten/dapp-kit";

import HomePage from "./components/HomePage";
import TablePage from "./components/TablePage";
import { config, validateConfig } from "./lib/config";

export default function App() {
  const account = useCurrentAccount();
  const isTestnet = config.network === "testnet";
  const configIssues = validateConfig();

  if (configIssues.length > 0) {
    return (
      <div className="app">
        <header className="topbar">
          <span className="brand">
            <div className="logo" />
            <span>Stack CRM</span>
          </span>
        </header>
        <main className="page">
          <div className="empty" style={{ marginTop: 60, textAlign: "left" }}>
            <h2 style={{ margin: "0 0 6px" }}>Setup required</h2>
            <p style={{ color: "var(--text-muted)", marginTop: 0 }}>
              The following values need to be set in{" "}
              <code>app/.env.local</code> before the app can run. Copy{" "}
              <code>app/.env.example</code> if you haven't already.
            </p>
            <ul style={{ marginTop: 14, paddingLeft: 0, listStyle: "none" }}>
              {configIssues.map((i) => (
                <li
                  key={i.key}
                  style={{
                    padding: "10px 14px",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--r-md)",
                    marginBottom: 8,
                    background: "var(--surface)",
                  }}
                >
                  <code style={{ fontWeight: 700 }}>{i.key}</code>
                  <div style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 4 }}>
                    {i.hint}
                  </div>
                </li>
              ))}
            </ul>
            <p style={{ color: "var(--text-subtle)", fontSize: 12.5 }}>
              After updating <code>.env.local</code>, restart{" "}
              <code>npm run dev</code> — Vite only picks up env changes on
              startup.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <Link
          to="/"
          className="brand"
          style={{ color: "inherit", textDecoration: "none" }}
        >
          <div className="logo" />
          <span>Stack CRM</span>
          <span
            className="trust-badge"
            title="End-to-end encrypted with Seal · stored on Walrus · ACL on Sui"
            style={{ marginLeft: 8 }}
          >
            <span className="dot" />
            E2E · Seal · Walrus · Sui
          </span>
          {isTestnet && (
            <span
              className="trust-badge"
              style={{
                marginLeft: 6,
                background: "var(--warn-soft)",
                borderColor: "#f1deb6",
                color: "#6d4408",
              }}
              title="Sui Testnet — gas (SUI) and storage (WAL) are paid from your wallet, but they're test tokens, not real money."
            >
              Testnet
            </span>
          )}
        </Link>
        <ConnectButton />
      </header>

      {account ? (
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/t/:tableId" element={<TablePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <main className="page">
          <div className="empty" style={{ marginTop: 60 }}>
            <div className="glyph">🔐</div>
            <h2 style={{ margin: "6px 0" }}>Connect a Sui wallet to begin</h2>
            <p
              style={{
                color: "var(--text-muted)",
                maxWidth: 480,
                margin: "0 auto",
              }}
            >
              Stack CRM is an encrypted, multi-principal CRM. Your tables are
              encrypted with Seal, stored on Walrus, and access-controlled by a
              shared object on Sui — no servers in between.
            </p>
            <p
              style={{
                color: "var(--text-subtle)",
                fontSize: 12.5,
                maxWidth: 480,
                margin: "12px auto 0",
              }}
            >
              {isTestnet ? (
                <>
                  This is a <strong>Testnet</strong> prototype: every write
                  consumes a small amount of test <strong>SUI</strong> (gas)
                  and test <strong>WAL</strong> (Walrus storage) from your own
                  wallet. They aren't real money — grab some from the{" "}
                  <a
                    href="https://faucet.sui.io"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Sui faucet
                  </a>{" "}
                  and the{" "}
                  <a
                    href="https://docs.wal.app/usage/web-tools.html"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Walrus faucet
                  </a>{" "}
                  before you start.
                </>
              ) : (
                <>
                  Every write (creating a table, committing changes, attaching a
                  file) is a transaction your wallet pays for in{" "}
                  <strong>SUI</strong> (gas) and <strong>WAL</strong> (Walrus
                  storage). Make sure your wallet is funded.
                </>
              )}
            </p>
          </div>
        </main>
      )}
    </div>
  );
}
