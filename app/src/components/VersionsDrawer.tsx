import { useSuiClient } from "@mysten/dapp-kit";
import { useQuery } from "@tanstack/react-query";

import { fetchTableHistory } from "@/lib/sui";
import { config } from "@/lib/config";
import { fmtRelative, shortAddr } from "@/lib/utils";

interface Props {
  tableId: string;
  onClose: () => void;
}

export default function VersionsDrawer({ tableId, onClose }: Props) {
  const suiClient = useSuiClient();

  const { data, isLoading } = useQuery({
    queryKey: ["history", tableId],
    queryFn: () => fetchTableHistory(suiClient, tableId),
  });

  return (
    <div
      className="scrim"
      onClick={onClose}
      style={{ background: "rgba(14, 23, 48, 0.2)" }}
    >
      <div
        className="drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h2 style={{ margin: 0, fontSize: 16 }}>Versions</h2>
          <button className="btn ghost sm" onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="body">
          {isLoading && <p style={{ color: "var(--text-muted)" }}>Loading…</p>}
          {!isLoading && (data?.length ?? 0) === 0 && (
            <p style={{ color: "var(--text-muted)" }}>
              No commits yet for this table.
            </p>
          )}
          {(data ?? []).map((v) => (
            <div key={v.version} className="version-row">
              <div className="head">
                <span>v{v.version}</span>
                <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>
                  {fmtRelative(v.tsMs)}
                </span>
              </div>
              <div className="meta">
                by {shortAddr(v.by)} ·{" "}
                <span style={{ fontFamily: "var(--mono)" }}>
                  {v.blobId.slice(0, 12)}…
                </span>{" "}
                ·{" "}
                <a
                  href={`${config.explorer}/object/${tableId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Sui ↗
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
