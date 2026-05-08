import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSuiClient,
} from "@mysten/dapp-kit";
import { nanoid } from "nanoid";

import {
  fetchTableSummary,
  txSave,
} from "@/lib/sui";
import { walrusGetStatus, walrusRead, walrusStore } from "@/lib/walrus";
import type { WalrusBlobStatus } from "@/lib/walrus";
import {
  buildSealClient,
  sealDecrypt,
  sealEncrypt,
  tableDataIdentity,
} from "@/lib/seal";
import { presetByKind } from "@/lib/presets";
import {
  KIND_LABELS,
  type Column,
  type Row,
  type TablePayload,
  type TableSummary,
} from "@/lib/types";
import { useSealSession } from "@/hooks/useSealSession";
import { useToast } from "@/hooks/useToast";

import AddColumnDialog from "./AddColumnDialog";
import Grid from "./Grid";
import MembersDialog from "./MembersDialog";
import CommitModal, { type CommitPhase } from "./CommitModal";
import VersionsDrawer from "./VersionsDrawer";

export default function TablePage() {
  const { tableId = "" } = useParams<{ tableId: string }>();
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();
  const { getSession } = useSealSession();
  const toast = useToast();

  // chain-of-truth
  const [summary, setSummary] = useState<TableSummary | null>(null);
  const [serverPayload, setServerPayload] = useState<TablePayload | null>(null);
  // working copy
  const [local, setLocal] = useState<TablePayload | null>(null);
  // ui dialogs
  const [showMembers, setShowMembers] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [commitPhase, setCommitPhase] = useState<CommitPhase | null>(null);
  // load lifecycle
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // walrus storage status (end_epoch, current_epoch) — refetched on load and
  // after extend.
  const [walrusStatus, setWalrusStatus] = useState<WalrusBlobStatus | null>(null);

  /** Full reload: pulls summary + re-decrypts payload. Overwrites local edits. */
  const reload = useCallback(async () => {
    setLoadError(null);
    try {
      const s = await fetchTableSummary(suiClient, tableId);
      setSummary(s);

      if (!s.dataBlobId) {
        const preset = presetByKind(s.kind);
        const empty: TablePayload = {
          schemaVersion: 1,
          schema: preset.schema,
          rows: [],
          attachmentIndex: [],
        };
        setServerPayload(empty);
        setLocal(empty);
      } else {
        const ciphertext = await walrusRead(s.dataBlobId);
        const sealClient = buildSealClient(suiClient);
        const sessionKey = await getSession();
        const plaintext = await sealDecrypt({
          client: sealClient,
          suiClient,
          sessionKey,
          tableId,
          identity: tableDataIdentity(tableId),
          data: ciphertext,
        });
        const decoded = JSON.parse(
          new TextDecoder().decode(plaintext),
        ) as TablePayload;
        setServerPayload(decoded);
        setLocal(decoded);
      }
    } catch (e) {
      console.error(e);
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [getSession, suiClient, tableId]);

  /** Lightweight refetch of the on-chain summary only (members, version). */
  const refreshSummary = useCallback(async () => {
    try {
      const s = await fetchTableSummary(suiClient, tableId);
      setSummary(s);
    } catch (e) {
      console.error(e);
    }
  }, [suiClient, tableId]);

  /** Refetch the current Walrus storage status. */
  const refreshWalrusStatus = useCallback(async () => {
    if (!summary?.dataBlobId) {
      setWalrusStatus(null);
      return;
    }
    const s = await walrusGetStatus(suiClient, summary.dataBlobId);
    setWalrusStatus(s);
  }, [suiClient, summary?.dataBlobId]);

  useEffect(() => {
    void refreshWalrusStatus();
  }, [refreshWalrusStatus]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const dirty = useMemo(() => {
    if (!serverPayload || !local) return false;
    return JSON.stringify(serverPayload) !== JSON.stringify(local);
  }, [serverPayload, local]);

  const dirtyCount = useMemo(() => {
    if (!serverPayload || !local) return 0;
    let n = 0;
    const before = new Map(serverPayload.rows.map((r) => [r.id, r]));
    const after = new Map(local.rows.map((r) => [r.id, r]));
    for (const r of after.values()) {
      const b = before.get(r.id);
      if (!b) n += 1;
      else if (JSON.stringify(b.cells) !== JSON.stringify(r.cells)) n += 1;
    }
    for (const r of before.values()) {
      if (!after.has(r.id)) n += 1;
    }
    if (
      JSON.stringify(serverPayload.schema) !== JSON.stringify(local.schema)
    ) {
      n += 1;
    }
    return n;
  }, [serverPayload, local]);

  // ---- editing helpers ----

  const updateCell = useCallback(
    (rowId: string, colId: string, value: unknown) => {
      setLocal((p) =>
        p
          ? {
              ...p,
              rows: p.rows.map((r) =>
                r.id === rowId
                  ? {
                      ...r,
                      cells: { ...r.cells, [colId]: value as Row["cells"][string] },
                      updatedAt: Date.now(),
                    }
                  : r,
              ),
            }
          : p,
      );
    },
    [],
  );

  const addRow = useCallback(() => {
    setLocal((p) =>
      p
        ? {
            ...p,
            rows: [
              ...p.rows,
              {
                id: nanoid(10),
                cells: {},
                createdAt: Date.now(),
                updatedAt: Date.now(),
              },
            ],
          }
        : p,
    );
  }, []);

  const removeRow = useCallback((rowId: string) => {
    setLocal((p) =>
      p
        ? {
            ...p,
            rows: p.rows.filter((r) => r.id !== rowId),
            attachmentIndex: p.attachmentIndex.filter(
              (a) => a.rowId !== rowId,
            ),
          }
        : p,
    );
  }, []);

  const addColumn = useCallback((col: Column) => {
    setLocal((p) =>
      p
        ? { ...p, schema: { columns: [...p.schema.columns, col] } }
        : p,
    );
  }, []);

  const renameColumn = useCallback((colId: string, newName: string) => {
    setLocal((p) =>
      p
        ? {
            ...p,
            schema: {
              columns: p.schema.columns.map((c) =>
                c.id === colId ? { ...c, name: newName } : c,
              ),
            },
          }
        : p,
    );
  }, []);

  const removeColumn = useCallback((colId: string) => {
    setLocal((p) =>
      p
        ? {
            ...p,
            schema: { columns: p.schema.columns.filter((c) => c.id !== colId) },
            rows: p.rows.map((r) => {
              const next = { ...r.cells };
              delete next[colId];
              return { ...r, cells: next };
            }),
            attachmentIndex: p.attachmentIndex.filter(
              (a) => a.colId !== colId,
            ),
          }
        : p,
    );
  }, []);

  /** Used by AttachmentCell: each new attachment is its own Walrus blob. */
  const onAttachmentUploaded = useCallback(
    (a: TablePayload["attachmentIndex"][number]) => {
      setLocal((p) =>
        p ? { ...p, attachmentIndex: [...p.attachmentIndex, a] } : p,
      );
    },
    [],
  );

  const onAttachmentRemoved = useCallback((id: string) => {
    setLocal((p) =>
      p
        ? {
            ...p,
            attachmentIndex: p.attachmentIndex.filter((a) => a.id !== id),
          }
        : p,
    );
  }, []);

  // ---- commit ----

  const commit = useCallback(async () => {
    if (!summary || !local || !account) return;
    setCommitPhase({ step: "encrypt", error: null });
    try {
      const sealClient = buildSealClient(suiClient);
      const encrypted = await sealEncrypt({
        client: sealClient,
        tableId,
        identity: tableDataIdentity(tableId),
        data: new TextEncoder().encode(JSON.stringify(local)),
      });

      setCommitPhase({ step: "walrus", error: null });
      const stored = await walrusStore(encrypted, account.address);
      if (!stored.blobObjectId) {
        throw new Error(
          "Walrus publisher returned an existing blob owned by someone else — cannot record this commit. Try a different operator from the public-publishers list.",
        );
      }

      setCommitPhase({ step: "sui", error: null });
      const tx = txSave({
        tableId,
        newBlobId: stored.blobId,
        newBlobObjectId: stored.blobObjectId,
        expectedVersion: BigInt(summary.version),
      });
      const res = await signAndExecute({ transaction: tx });
      await suiClient.waitForTransaction({ digest: res.digest });

      setCommitPhase({ step: "done", error: null });
      toast.push("Committed");
      await reload();
      setTimeout(() => setCommitPhase(null), 900);
    } catch (e) {
      console.error(e);
      setCommitPhase((p) =>
        p ? { ...p, error: (e as Error).message } : null,
      );
    }
  }, [account, local, reload, signAndExecute, suiClient, summary, tableId, toast]);

  // ---- render ----

  if (loading) {
    return (
      <main className="page">
        <Link to="/" style={{ color: "var(--text-muted)" }}>
          ← Back
        </Link>
        <div className="empty" style={{ marginTop: 14 }}>
          <div className="glyph">🔓</div>
          Decrypting table…
        </div>
      </main>
    );
  }
  if (loadError) {
    return (
      <main className="page">
        <Link to="/" style={{ color: "var(--text-muted)" }}>
          ← Back
        </Link>
        <div className="empty" style={{ marginTop: 14 }}>
          <div className="glyph">⚠️</div>
          <h2 style={{ margin: "6px 0" }}>Couldn't load table</h2>
          <p style={{ color: "var(--text-muted)" }}>{loadError}</p>
          <button className="btn" onClick={reload}>
            Retry
          </button>
        </div>
      </main>
    );
  }
  if (!summary || !local) return null;

  const isOwner = account?.address === summary.owner;

  return (
    <main className="page">
      <Link to="/" style={{ color: "var(--text-muted)", fontSize: 13 }}>
        ← My Tables
      </Link>

      <div className="page-header" style={{ marginTop: 12 }}>
        <div>
          <h1 className="page-title">{summary.name}</h1>
          <p className="page-subtitle">
            {KIND_LABELS[summary.kind]} · {summary.members.length + 1}{" "}
            {summary.members.length + 1 === 1 ? "principal" : "principals"} ·
            v{summary.version}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn"
            onClick={() => setShowAddColumn(true)}
            title="Add a new field to this table (any principal can do this)"
          >
            + Add field
          </button>
          <button
            className="btn ghost"
            onClick={() => setShowVersions(true)}
            title="Past commits"
          >
            ⏱ Versions
          </button>
          <button
            className="btn"
            onClick={() => setShowMembers(true)}
          >
            🧑‍🤝‍🧑 {summary.members.length + 1}
          </button>
          <button
            className="btn primary"
            onClick={() => setCommitPhase({ step: "review", error: null })}
            disabled={!dirty}
            title={dirty ? "Commit changes" : "No changes to commit"}
          >
            🔒 Commit & Encrypt
          </button>
        </div>
      </div>

      {dirty && (
        <div className="dirty-banner">
          <span className="pill">{dirtyCount}</span>
          <span>
            Unsaved changes — they live only in your browser until you commit.
          </span>
          <button
            className="btn sm ghost"
            style={{ marginLeft: "auto" }}
            onClick={() => setLocal(serverPayload)}
            title="Discard local changes"
          >
            Discard
          </button>
        </div>
      )}

      <div className="table-shell" style={{ marginTop: 14 }}>
        <Grid
          payload={local}
          tableId={tableId}
          updateCell={updateCell}
          addRow={addRow}
          removeRow={removeRow}
          renameColumn={renameColumn}
          removeColumn={removeColumn}
          onAttachmentUploaded={onAttachmentUploaded}
          onAttachmentRemoved={onAttachmentRemoved}
          onRequestAddColumn={() => setShowAddColumn(true)}
        />
        <div className="statusbar">
          <span>
            {dirty
              ? `${dirtyCount} pending change${dirtyCount === 1 ? "" : "s"}`
              : `Synced · v${summary.version}`}
            {walrusStatus?.endEpoch != null && (
              <>
                {" · "}
                <span title="Walrus storage end epoch (extend from Members → Storage)">
                  Storage: epoch {walrusStatus.endEpoch}
                  {walrusStatus.currentEpoch != null &&
                    ` (${Math.max(
                      0,
                      walrusStatus.endEpoch - walrusStatus.currentEpoch,
                    )} epochs left)`}
                </span>
              </>
            )}
          </span>
          <span className="stack-pills">
            <span className="stack-pill">🔒 Seal</span>
            <span className="stack-pill">🐳 Walrus</span>
            <span className="stack-pill">⛓ Sui</span>
          </span>
        </div>
      </div>

      {showMembers && (
        <MembersDialog
          summary={summary}
          isOwner={isOwner}
          walrusStatus={walrusStatus}
          onWalrusStatusChanged={refreshWalrusStatus}
          onClose={() => setShowMembers(false)}
          onMembersChanged={refreshSummary}
        />
      )}
      {showVersions && (
        <VersionsDrawer
          tableId={tableId}
          onClose={() => setShowVersions(false)}
        />
      )}
      {commitPhase && (
        <CommitModal
          phase={commitPhase}
          dirtyCount={dirtyCount}
          onConfirm={commit}
          onClose={() => setCommitPhase(null)}
        />
      )}
      {showAddColumn && (
        <AddColumnDialog
          onClose={() => setShowAddColumn(false)}
          onAdd={(col) => {
            addColumn(col);
            setShowAddColumn(false);
          }}
        />
      )}
    </main>
  );
}
