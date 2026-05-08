import { useEffect, useRef, useState } from "react";
import { useSuiClient } from "@mysten/dapp-kit";
import { nanoid } from "nanoid";

import {
  attachmentIdentity,
  buildSealClient,
  sealDecrypt,
  sealEncrypt,
} from "@/lib/seal";
import { walrusRead, walrusStore } from "@/lib/walrus";
import { useSealSession } from "@/hooks/useSealSession";
import { useToast } from "@/hooks/useToast";
import { fmtBytes } from "@/lib/utils";
import type { AttachmentRef } from "@/lib/types";

interface Props {
  rowId: string;
  colId: string;
  tableId: string;
  attachments: AttachmentRef[];
  onUploaded: (a: AttachmentRef) => void;
  onRemoved: (id: string) => void;
}

export default function AttachmentCell({
  rowId,
  colId,
  tableId,
  attachments,
  onUploaded,
  onRemoved,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const suiClient = useSuiClient();
  const { getSession } = useSealSession();
  const toast = useToast();

  const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);
  const [previewing, setPreviewing] = useState<AttachmentRef | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const sealClient = buildSealClient(suiClient);
      for (const f of Array.from(files)) {
        const attId = nanoid(10);
        const bytes = new Uint8Array(await f.arrayBuffer());
        const encrypted = await sealEncrypt({
          client: sealClient,
          tableId,
          identity: attachmentIdentity(tableId, attId),
          data: bytes,
        });
        const blobId = await walrusStore(encrypted);
        onUploaded({
          id: attId,
          rowId,
          colId,
          blobId,
          name: f.name,
          mime: f.type || "application/octet-stream",
          size: f.size,
          createdAt: Date.now(),
        });
      }
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setUploading(false);
    }
  }

  async function preview(a: AttachmentRef) {
    setPreviewing(a);
  }

  return (
    <div className="attach-cell">
      <div
        className={`attach-drop${drag ? " drag" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        {uploading
          ? "Encrypting & uploading…"
          : "Drop a file · or click to choose"}
        {!uploading && (
          <div
            style={{
              fontSize: 10.5,
              color: "var(--text-subtle)",
              marginTop: 2,
            }}
          >
            Encrypted with Seal · stored on Walrus (uses WAL from your wallet)
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          multiple
          style={{ display: "none" }}
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>
      {attachments.length > 0 && (
        <div className="attach-list">
          {attachments.map((a) => (
            <span key={a.id} className="attach-chip">
              <span
                style={{ cursor: "pointer" }}
                title="Decrypt & preview"
                onClick={() => preview(a)}
              >
                📎 {a.name}
              </span>
              <span style={{ color: "var(--text-subtle)", fontSize: 11 }}>
                {fmtBytes(a.size)}
              </span>
              <span
                className="x"
                onClick={() => onRemoved(a.id)}
                title="Remove from row (commit to persist)"
              >
                ✕
              </span>
            </span>
          ))}
        </div>
      )}

      {previewing && (
        <PreviewDrawer
          attachment={previewing}
          tableId={tableId}
          getSession={getSession}
          onClose={() => setPreviewing(null)}
        />
      )}
    </div>
  );
}

function PreviewDrawer({
  attachment,
  tableId,
  getSession,
  onClose,
}: {
  attachment: AttachmentRef;
  tableId: string;
  getSession: ReturnType<typeof useSealSession>["getSession"];
  onClose: () => void;
}) {
  const suiClient = useSuiClient();
  const [stage, setStage] = useState<"walrus" | "seal" | "ready" | "error">(
    "walrus",
  );
  const [error, setError] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cipher = await walrusRead(attachment.blobId);
        if (cancelled) return;
        setStage("seal");
        const sealClient = buildSealClient(suiClient);
        const sessionKey = await getSession();
        const plaintext = await sealDecrypt({
          client: sealClient,
          suiClient,
          sessionKey,
          tableId,
          identity: attachmentIdentity(tableId, attachment.id),
          data: cipher,
        });
        if (cancelled) return;
        const blob = new Blob([plaintext], {
          type: attachment.mime || "application/octet-stream",
        });
        setObjectUrl(URL.createObjectURL(blob));
        setStage("ready");
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message);
          setStage("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attachment.id, attachment.blobId, attachment.mime, getSession, suiClient, tableId]);

  return (
    <div className="scrim" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{attachment.name}</h2>
          <button className="btn ghost sm" onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="body">
          <div style={{ marginBottom: 12, color: "var(--text-muted)", fontSize: 13 }}>
            {fmtBytes(attachment.size)} · {attachment.mime} · Walrus blob{" "}
            <span style={{ fontFamily: "var(--mono)" }}>
              {attachment.blobId.slice(0, 12)}…
            </span>
          </div>
          {stage !== "ready" && (
            <div>
              <Step
                label="Fetching from Walrus"
                state={
                  stage === "walrus"
                    ? "pending"
                    : stage === "error" && !objectUrl
                    ? "error"
                    : "done"
                }
              />
              <Step
                label="Decrypting via Seal"
                state={
                  stage === "seal"
                    ? "pending"
                    : stage === "error" && objectUrl === null
                    ? "error"
                    : stage === "ready"
                    ? "done"
                    : "idle"
                }
              />
              {error && (
                <div
                  style={{
                    color: "var(--danger)",
                    marginTop: 10,
                    fontSize: 13,
                  }}
                >
                  {error}
                </div>
              )}
            </div>
          )}
          {objectUrl && (
            <div>
              {attachment.mime.startsWith("image/") ? (
                <img
                  src={objectUrl}
                  style={{ width: "100%", borderRadius: 8 }}
                  alt={attachment.name}
                />
              ) : (
                <a
                  className="btn primary"
                  href={objectUrl}
                  download={attachment.name}
                >
                  Download decrypted file
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Step({
  label,
  state,
}: {
  label: string;
  state: "idle" | "pending" | "done" | "error";
}) {
  return (
    <div className={`commit-step ${state === "idle" ? "" : state}`}>
      <div className="icon">
        {state === "done" ? "✓" : state === "error" ? "!" : state === "pending" ? "↻" : "•"}
      </div>
      <div>
        <div className="label">{label}</div>
      </div>
    </div>
  );
}
