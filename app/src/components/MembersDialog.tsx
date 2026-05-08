import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSuiClient,
} from "@mysten/dapp-kit";

import { txAddMember, txDeleteTable, txRemoveMember } from "@/lib/sui";
import { isAddress, looksLikeSuiNS, shortAddr } from "@/lib/utils";
import { walrusBuildExtendTx } from "@/lib/walrus";
import type { WalrusBlobStatus } from "@/lib/walrus";
import type { TableSummary } from "@/lib/types";
import { useToast } from "@/hooks/useToast";

interface Props {
  summary: TableSummary;
  isOwner: boolean;
  walrusStatus: WalrusBlobStatus | null;
  onWalrusStatusChanged: () => void;
  onClose: () => void;
  onMembersChanged: () => void;
}

export default function MembersDialog({
  summary,
  isOwner,
  walrusStatus,
  onWalrusStatusChanged,
  onClose,
  onMembersChanged,
}: Props) {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();
  const toast = useToast();
  const navigate = useNavigate();

  const [draft, setDraft] = useState("");
  const [working, setWorking] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [extendEpochs, setExtendEpochs] = useState<number>(5);

  async function extendStorage() {
    if (!summary.dataBlobObjectId) {
      toast.push("This table doesn't have a Walrus blob to extend yet", "error");
      return;
    }
    if (!Number.isFinite(extendEpochs) || extendEpochs <= 0) {
      toast.push("Enter a positive number of epochs", "error");
      return;
    }
    try {
      setWorking(true);
      const tx = await walrusBuildExtendTx({
        suiClient,
        blobObjectId: summary.dataBlobObjectId,
        epochs: extendEpochs,
      });
      const res = await signAndExecute({ transaction: tx });
      await suiClient.waitForTransaction({ digest: res.digest });
      toast.push(`Extended storage by ${extendEpochs} epoch${extendEpochs === 1 ? "" : "s"}`);
      onWalrusStatusChanged();
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setWorking(false);
    }
  }

  async function deleteTable() {
    try {
      setWorking(true);
      const res = await signAndExecute({
        transaction: txDeleteTable({ tableId: summary.id }),
      });
      await suiClient.waitForTransaction({ digest: res.digest });
      toast.push("Table deleted");
      navigate("/", { replace: true });
    } catch (e) {
      toast.push((e as Error).message, "error");
      setConfirmingDelete(false);
    } finally {
      setWorking(false);
    }
  }

  async function add() {
    const v = draft.trim();
    if (!v) return;

    let address: string | null = null;
    if (isAddress(v)) {
      address = v;
    } else if (looksLikeSuiNS(v)) {
      try {
        const res = await suiClient.resolveNameServiceAddress({ name: v });
        address = res ?? null;
      } catch {
        // fallthrough
      }
    }
    if (!address) {
      toast.push("Couldn't resolve to a Sui address", "error");
      return;
    }
    if (address === summary.owner || summary.members.includes(address)) {
      toast.push("Already a principal", "error");
      return;
    }

    try {
      setWorking(true);
      const res = await signAndExecute({
        transaction: txAddMember({ tableId: summary.id, member: address }),
      });
      await suiClient.waitForTransaction({ digest: res.digest });
      toast.push("Member added");
      setDraft("");
      onMembersChanged();
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setWorking(false);
    }
  }

  async function remove(addr: string) {
    if (!window.confirm(`Remove ${shortAddr(addr)} as a principal?`)) return;
    try {
      setWorking(true);
      const res = await signAndExecute({
        transaction: txRemoveMember({ tableId: summary.id, member: addr }),
      });
      await suiClient.waitForTransaction({ digest: res.digest });
      toast.push("Member removed");
      onMembersChanged();
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="scrim" onClick={() => !working && onClose()}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Principals</h2>
          <button className="btn ghost sm" onClick={onClose} disabled={working}>
            ✕
          </button>
        </header>
        <div className="body">
          <p style={{ color: "var(--text-muted)", marginTop: 0 }}>
            Anyone listed here can decrypt this table via Seal and submit
            commits. Adding a member is a single Sui transaction; access is
            granted as soon as it's confirmed.
          </p>

          <div className="member-row">
            <div className="member-meta">
              <span className="principal">
                {summary.owner === account?.address
                  ? "You"
                  : shortAddr(summary.owner)}
              </span>
              <span className="role">Owner</span>
            </div>
            <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>
              cannot be removed
            </span>
          </div>

          {summary.members.map((m) => (
            <div className="member-row" key={m}>
              <div className="member-meta">
                <span className="principal">
                  {m === account?.address ? "You" : shortAddr(m)}
                </span>
                <span className="role">Member</span>
              </div>
              {isOwner && (
                <button
                  className="btn ghost sm danger"
                  onClick={() => remove(m)}
                  disabled={working}
                >
                  Remove
                </button>
              )}
            </div>
          ))}

          {isOwner && (
            <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
              <input
                className="input"
                placeholder="0x… address  or  name.sui"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") add();
                }}
                disabled={working}
              />
              <button
                className="btn primary"
                onClick={add}
                disabled={working || !draft.trim()}
              >
                Add
              </button>
            </div>
          )}
          {!isOwner && (
            <p style={{ color: "var(--text-muted)", fontSize: 12 }}>
              Only the owner can manage principals.
            </p>
          )}

          <div
            style={{
              marginTop: 24,
              paddingTop: 16,
              borderTop: "1px solid var(--border)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                marginBottom: 6,
              }}
            >
              Storage
            </div>
            <div
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginBottom: 10,
              }}
            >
              {walrusStatus?.endEpoch != null ? (
                <>
                  Encrypted payload expires at Walrus epoch{" "}
                  <strong>{walrusStatus.endEpoch}</strong>
                  {walrusStatus.currentEpoch != null && (
                    <>
                      {" "}({Math.max(
                        0,
                        walrusStatus.endEpoch - walrusStatus.currentEpoch,
                      )}{" "}
                      epoch
                      {walrusStatus.endEpoch - walrusStatus.currentEpoch === 1
                        ? ""
                        : "s"}{" "}
                      from now).
                    </>
                  )}
                </>
              ) : (
                <>Storage status unknown. The table's Walrus blob may still be propagating.</>
              )}
            </div>
            {isOwner ? (
              summary.dataBlobObjectId ? (
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <label
                    style={{ fontSize: 12.5, color: "var(--text-muted)" }}
                  >
                    Extend by
                  </label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={200}
                    style={{ width: 90 }}
                    value={extendEpochs}
                    onChange={(e) => setExtendEpochs(Number(e.target.value))}
                    disabled={working}
                  />
                  <span
                    style={{ fontSize: 12.5, color: "var(--text-muted)" }}
                  >
                    epoch{extendEpochs === 1 ? "" : "s"}
                  </span>
                  <button
                    className="btn primary sm"
                    style={{ marginLeft: "auto" }}
                    onClick={extendStorage}
                    disabled={working}
                  >
                    {working ? "Extending…" : "Extend storage"}
                  </button>
                </div>
              ) : (
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--text-subtle)",
                    margin: 0,
                  }}
                >
                  Extend isn't available for this table — its Walrus blob
                  isn't owned by your wallet (the publisher returned a
                  pre-existing certified blob). Re-commit any change to
                  re-upload under your wallet.
                </p>
              )
            ) : (
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-subtle)",
                  margin: 0,
                }}
              >
                Only the owner can extend storage (the Walrus blob is owned
                by their wallet).
              </p>
            )}
          </div>

          {isOwner && (
            <div
              style={{
                marginTop: 24,
                paddingTop: 16,
                borderTop: "1px solid var(--border)",
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: "var(--danger)",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  marginBottom: 6,
                }}
              >
                Danger zone
              </div>
              {!confirmingDelete ? (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12.5,
                      color: "var(--text-muted)",
                    }}
                  >
                    Permanently destroy this Table on Sui. Members lose access
                    immediately. The encrypted Walrus blob will eventually
                    expire on its own.
                  </span>
                  <button
                    className="btn sm danger"
                    onClick={() => setConfirmingDelete(true)}
                    disabled={working}
                  >
                    Delete table
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    background: "var(--danger-soft)",
                    border: "1px solid #f0c8c8",
                    borderRadius: "var(--r-md)",
                    padding: 12,
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      color: "var(--danger)",
                      marginBottom: 8,
                    }}
                  >
                    This is irreversible. Type <code>{summary.name}</code> to
                    confirm.
                  </div>
                  <ConfirmDeleteRow
                    expected={summary.name}
                    onCancel={() => setConfirmingDelete(false)}
                    onConfirm={deleteTable}
                    disabled={working}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ConfirmDeleteRow({
  expected,
  onCancel,
  onConfirm,
  disabled,
}: {
  expected: string;
  onCancel: () => void;
  onConfirm: () => void;
  disabled: boolean;
}) {
  const [val, setVal] = useState("");
  const ok = val.trim() === expected;
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <input
        className="input"
        autoFocus
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder={expected}
        disabled={disabled}
      />
      <button className="btn sm" onClick={onCancel} disabled={disabled}>
        Cancel
      </button>
      <button
        className="btn sm danger"
        style={{
          background: ok ? "var(--danger)" : undefined,
          color: ok ? "white" : undefined,
          borderColor: ok ? "var(--danger)" : undefined,
        }}
        disabled={!ok || disabled}
        onClick={onConfirm}
      >
        {disabled ? "Deleting…" : "Delete forever"}
      </button>
    </div>
  );
}
