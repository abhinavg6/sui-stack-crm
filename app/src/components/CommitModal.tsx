export type CommitStep = "review" | "encrypt" | "walrus" | "sui" | "done";
export interface CommitPhase {
  step: CommitStep;
  error: string | null;
}

interface Props {
  phase: CommitPhase;
  dirtyCount: number;
  onConfirm: () => void;
  onClose: () => void;
}

const STEPS: Array<{ key: CommitStep; label: string; sublabel: string }> = [
  {
    key: "encrypt",
    label: "Encrypting locally",
    sublabel: "Seal threshold encryption · keys never leave your device",
  },
  {
    key: "walrus",
    label: "Uploading to Walrus",
    sublabel: "Encrypted bytes only · returns a content-addressed blob id",
  },
  {
    key: "sui",
    label: "Recording on Sui",
    sublabel: "One transaction; bumps the table version",
  },
];

function stateOf(step: CommitStep, phase: CommitStep): "idle" | "pending" | "done" | "error" {
  const order: CommitStep[] = ["review", "encrypt", "walrus", "sui", "done"];
  const a = order.indexOf(step);
  const b = order.indexOf(phase);
  if (b < a) return "idle";
  if (b === a) return phase === "done" ? "done" : "pending";
  return "done";
}

export default function CommitModal({ phase, dirtyCount, onConfirm, onClose }: Props) {
  const inProgress =
    phase.step === "encrypt" ||
    phase.step === "walrus" ||
    phase.step === "sui";

  return (
    <div className="scrim" onClick={() => !inProgress && onClose()}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>
            Commit {dirtyCount} change{dirtyCount === 1 ? "" : "s"}
          </h2>
          {!inProgress && (
            <button className="btn ghost sm" onClick={onClose}>
              ✕
            </button>
          )}
        </header>
        <div className="body">
          {phase.step === "review" ? (
            <div style={{ color: "var(--text-muted)", marginTop: 0 }}>
              <p style={{ marginTop: 0 }}>
                We'll re-encrypt the entire table payload locally with Seal,
                upload the ciphertext to Walrus, and record the new blob id
                with one Sui transaction. Members will see your changes the
                next time they refresh.
              </p>
              <p style={{ fontSize: 12.5, marginBottom: 0 }}>
                The Walrus upload and the Sui transaction are both paid for
                from <strong>your wallet</strong> — a small amount of{" "}
                <strong>WAL</strong> for storage and <strong>SUI</strong> for
                gas. On Testnet they're test tokens, not real money.
              </p>
            </div>
          ) : (
            <div>
              {STEPS.map((s) => {
                const state = stateOf(s.key, phase.step);
                return (
                  <div key={s.key} className={`commit-step ${state}`}>
                    <div className="icon">
                      {state === "done"
                        ? "✓"
                        : state === "pending"
                        ? "↻"
                        : state === "error"
                        ? "!"
                        : "•"}
                    </div>
                    <div>
                      <div className="label">{s.label}</div>
                      <div className="sublabel">{s.sublabel}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {phase.error && (
            <div
              style={{
                background: "var(--danger-soft)",
                color: "var(--danger)",
                padding: "10px 12px",
                borderRadius: "var(--r-md)",
                marginTop: 12,
                fontSize: 13,
              }}
            >
              {phase.error}
              {phase.error.toLowerCase().includes("version") && (
                <div style={{ color: "var(--text-muted)", marginTop: 6 }}>
                  Someone else committed since you loaded the table. Close this
                  dialog, refresh, and re-apply your edits.
                </div>
              )}
            </div>
          )}
        </div>
        <footer>
          {phase.step === "review" ? (
            <>
              <button className="btn ghost" onClick={onClose}>
                Not yet
              </button>
              <button className="btn primary" onClick={onConfirm}>
                🔒 Commit & Encrypt
              </button>
            </>
          ) : phase.step === "done" ? (
            <button className="btn primary" onClick={onClose}>
              Close
            </button>
          ) : phase.error ? (
            <button className="btn" onClick={onClose}>
              Close
            </button>
          ) : (
            <button className="btn ghost" disabled>
              Working…
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
