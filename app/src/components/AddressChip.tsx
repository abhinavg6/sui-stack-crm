import { useEffect, useState } from "react";
import { useSuiClient } from "@mysten/dapp-kit";

import { config } from "@/lib/config";
import { enrichAddress, type AddressEnrichment } from "@/lib/suins";
import { fmtRelative, isAddress, looksLikeSuiNS, shortAddr } from "@/lib/utils";

interface Props {
  value: string;
  onChange: (v: string) => void;
}

export default function AddressChip({ value, onChange }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [enrichment, setEnrichment] = useState<AddressEnrichment | null>(null);
  const [showPopover, setShowPopover] = useState(false);
  const suiClient = useSuiClient();

  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    let cancelled = false;
    if (!isAddress(value)) {
      setEnrichment(null);
      return;
    }
    enrichAddress(suiClient, value)
      .then((res) => !cancelled && setEnrichment(res))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [suiClient, value]);

  if (editing || !value) {
    return (
      <input
        autoFocus={editing}
        value={draft}
        placeholder="0x… or name.sui"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEditing(false);
          if (draft !== value) onChange(draft.trim());
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
        onClick={() => setEditing(true)}
      />
    );
  }

  const valid = isAddress(value) || looksLikeSuiNS(value);
  return (
    <div style={{ position: "relative", width: "100%" }}>
      <span
        className="addr-chip"
        onClick={() => setShowPopover((s) => !s)}
        onDoubleClick={() => setEditing(true)}
        title="Click to expand · double-click to edit"
        style={!valid ? { borderColor: "var(--danger)" } : undefined}
      >
        {enrichment?.suins ? (
          <>
            <span className="suins">{enrichment.suins}</span>
            <span className="short">{shortAddr(value)}</span>
          </>
        ) : looksLikeSuiNS(value) ? (
          <span className="suins">{value}</span>
        ) : (
          <span className="short">{shortAddr(value)}</span>
        )}
      </span>
      {showPopover && enrichment && (
        <Popover
          enrichment={enrichment}
          onClose={() => setShowPopover(false)}
          onEdit={() => {
            setShowPopover(false);
            setEditing(true);
          }}
        />
      )}
    </div>
  );
}

function Popover({
  enrichment,
  onClose,
  onEdit,
}: {
  enrichment: AddressEnrichment;
  onClose: () => void;
  onEdit: () => void;
}) {
  return (
    <div
      style={{
        position: "absolute",
        top: "calc(100% + 6px)",
        left: 0,
        zIndex: 20,
        background: "var(--surface)",
        border: "1px solid var(--border-strong)",
        borderRadius: "var(--r-md)",
        boxShadow: "var(--shadow-md)",
        padding: 12,
        minWidth: 260,
        fontFamily: "var(--font)",
      }}
      onMouseLeave={onClose}
    >
      <div
        style={{
          fontSize: 12,
          color: "var(--text-subtle)",
          marginBottom: 6,
        }}
      >
        Sui address
      </div>
      <div style={{ fontFamily: "var(--mono)", fontSize: 12 }}>
        {enrichment.address}
      </div>
      <div
        style={{
          height: 1,
          background: "var(--border)",
          margin: "10px 0",
        }}
      />
      <Stat
        label="SuiNS"
        value={enrichment.suins ?? "—"}
        mono={!enrichment.suins}
      />
      <Stat
        label="Last activity"
        value={
          enrichment.lastActivityMs
            ? fmtRelative(enrichment.lastActivityMs)
            : "—"
        }
      />
      <Stat
        label="Recent txns"
        value={
          enrichment.txnCount === null
            ? "—"
            : enrichment.txnCount >= 50
            ? "50+"
            : String(enrichment.txnCount)
        }
      />
      <Stat
        label="Owned objects"
        value={enrichment.ownedObjectCount?.toString() ?? "—"}
      />
      <div
        style={{
          display: "flex",
          gap: 6,
          marginTop: 10,
          justifyContent: "space-between",
        }}
      >
        <a
          href={`${config.explorer}/address/${enrichment.address}`}
          target="_blank"
          rel="noreferrer"
          style={{ fontSize: 12 }}
        >
          Open on explorer ↗
        </a>
        <button className="btn ghost sm" onClick={onEdit}>
          Edit
        </button>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        fontSize: 12.5,
        padding: "4px 0",
      }}
    >
      <span style={{ color: "var(--text-muted)" }}>{label}</span>
      <span style={{ fontFamily: mono ? "var(--mono)" : "var(--font)" }}>
        {value}
      </span>
    </div>
  );
}
