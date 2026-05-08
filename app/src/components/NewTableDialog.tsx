import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSuiClient,
} from "@mysten/dapp-kit";

import { config } from "@/lib/config";
import { txCreateTable, txSave } from "@/lib/sui";
import { walrusStore } from "@/lib/walrus";
import {
  buildSealClient,
  sealEncrypt,
  tableDataIdentity,
} from "@/lib/seal";
import { presetByKind, PRESETS, emptyPayload } from "@/lib/presets";
import { TableKind, type TablePayload } from "@/lib/types";
import { useToast } from "@/hooks/useToast";

interface Props {
  onClose: () => void;
  onCreated: (tableId: string) => void;
}

export default function NewTableDialog({ onClose, onCreated }: Props) {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();
  const navigate = useNavigate();
  const toast = useToast();

  const [kind, setKind] = useState<TableKind>(TableKind.Contacts);
  const [name, setName] = useState<string>("Contacts");
  const [withDemo, setWithDemo] = useState<boolean>(true);
  const [working, setWorking] = useState<string | null>(null);

  const preset = presetByKind(kind);

  function selectPreset(k: TableKind) {
    setKind(k);
    setName(presetByKind(k).label);
  }

  async function onCreate() {
    if (!account) {
      toast.push("Connect a wallet first", "error");
      return;
    }
    if (!name.trim()) return;

    try {
      setWorking("Creating table on Sui…");
      const createTx = txCreateTable({ name: name.trim(), kind });
      const createRes = await signAndExecute({
        transaction: createTx,
      });
      // Wait for the tx to be indexed and pull effects.
      const effects = await suiClient.waitForTransaction({
        digest: createRes.digest,
        options: { showObjectChanges: true, showEffects: true },
      });

      const created = (effects.objectChanges ?? []).find(
        (c): c is Extract<typeof c, { type: "created" }> =>
          c.type === "created" &&
          typeof c.objectType === "string" &&
          c.objectType.endsWith("::table::Table"),
      );
      if (!created) {
        throw new Error("Couldn't find the new Table object in tx effects");
      }
      const tableId = created.objectId;

      setWorking("Encrypting initial payload…");
      const payload: TablePayload = {
        ...emptyPayload(preset.schema),
        rows: withDemo ? preset.demoRows() : [],
      };
      const sealClient = buildSealClient(suiClient);
      const encrypted = await sealEncrypt({
        client: sealClient,
        tableId,
        identity: tableDataIdentity(tableId),
        data: new TextEncoder().encode(JSON.stringify(payload)),
      });

      setWorking("Uploading to Walrus…");
      const stored = await walrusStore(encrypted, account.address);
      if (!stored.blobObjectId) {
        throw new Error(
          "Walrus publisher did not transfer blob ownership to this wallet — extend-storage will be unavailable. Try a different operator from the public-publishers list.",
        );
      }

      setWorking("Recording on Sui…");
      const saveTx = txSave({
        tableId,
        newBlobId: stored.blobId,
        newBlobObjectId: stored.blobObjectId,
        expectedVersion: 0n,
      });
      const saveRes = await signAndExecute({ transaction: saveTx });
      await suiClient.waitForTransaction({ digest: saveRes.digest });

      toast.push("Table created");
      setWorking(null);
      onCreated(tableId);
      navigate(`/t/${tableId}`);
    } catch (e) {
      console.error(e);
      toast.push((e as Error).message, "error");
      setWorking(null);
    }
  }

  return (
    <div className="scrim" onClick={() => !working && onClose()}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>New Table</h2>
          <button
            className="btn ghost sm"
            onClick={onClose}
            disabled={!!working}
          >
            ✕
          </button>
        </header>
        <div className="body">
          <div className="field">
            <label>Choose a base</label>
            <div className="preset-grid">
              {PRESETS.map((p) => (
                <button
                  key={p.kind}
                  className="preset"
                  type="button"
                  aria-pressed={p.kind === kind}
                  onClick={() => selectPreset(p.kind)}
                >
                  <div className="name">{p.label}</div>
                  <div className="desc">{p.description}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Q3 Pipeline"
              autoFocus
            />
          </div>

          {preset.kind !== TableKind.Custom && (
            <div className="field" style={{ marginBottom: 6 }}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={withDemo}
                  onChange={(e) => setWithDemo(e.target.checked)}
                />
                Load demo data ({preset.demoRows().length} rows)
              </label>
            </div>
          )}

          <div
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-md)",
              padding: "10px 12px",
              fontSize: 12.5,
              color: "var(--text-muted)",
            }}
          >
            <div style={{ fontWeight: 600, color: "var(--text)", marginBottom: 4 }}>
              What happens when you click Create
            </div>
            We encrypt the initial payload with Seal MPC, upload the ciphertext to
            Walrus, and create the on-chain Table object on Sui. Two transactions
            from <strong>your wallet</strong> — they'll cost a small amount of{" "}
            <strong>SUI</strong> (gas) and <strong>WAL</strong> (Walrus storage).
            {config.network === "testnet" &&
              " On Testnet these are test tokens, not real money."}
          </div>
          {working && (
            <p style={{ color: "var(--accent-strong)", fontSize: 13, marginTop: 8 }}>
              {working}
            </p>
          )}
        </div>
        <footer>
          <button
            className="btn ghost"
            onClick={onClose}
            disabled={!!working}
          >
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={onCreate}
            disabled={!!working || !name.trim()}
          >
            {working ? "Working…" : "Create"}
          </button>
        </footer>
      </div>
    </div>
  );
}
