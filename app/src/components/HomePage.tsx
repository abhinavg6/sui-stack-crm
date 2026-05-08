import { useState } from "react";
import { Link } from "react-router-dom";
import {
  useCurrentAccount,
  useSuiClient,
} from "@mysten/dapp-kit";
import { useQuery } from "@tanstack/react-query";

import {
  fetchTableSummary,
  fetchUserTableIds,
} from "@/lib/sui";
import { KIND_LABELS, type TableSummary } from "@/lib/types";
import { fmtRelative } from "@/lib/utils";
import NewTableDialog from "./NewTableDialog";

export default function HomePage() {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const [showNew, setShowNew] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["userTables", account?.address],
    enabled: !!account,
    queryFn: async (): Promise<TableSummary[]> => {
      const ids = await fetchUserTableIds(suiClient, account!.address);
      const summaries = await Promise.all(
        ids.map((id) =>
          fetchTableSummary(suiClient, id).catch(() => null),
        ),
      );
      return summaries
        .filter((s): s is TableSummary => !!s)
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    },
  });

  const tables = data ?? [];

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Tables</h1>
          <p className="page-subtitle">
            Tables you own or have been added to as a principal.
          </p>
        </div>
        <button className="btn primary" onClick={() => setShowNew(true)}>
          + New Table
        </button>
      </div>

      {isLoading ? (
        <div className="empty">Loading…</div>
      ) : tables.length === 0 ? (
        <div className="empty">
          <div className="glyph">🗂️</div>
          <h2 style={{ margin: "6px 0" }}>No tables yet</h2>
          <p style={{ color: "var(--text-muted)", maxWidth: 480, margin: "8px auto 14px" }}>
            Spin up a new base — Contacts, Deals, Partners, or Custom.
            Everything is encrypted client-side, stored on Walrus, and gated by
            an on-chain ACL.
          </p>
          <button className="btn primary" onClick={() => setShowNew(true)}>
            + New Table
          </button>
        </div>
      ) : (
        <div className="card-grid">
          {tables.map((t) => (
            <Link
              key={t.id}
              to={`/t/${t.id}`}
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <div className="card">
                <div className="kind-chip">{KIND_LABELS[t.kind]}</div>
                <div className="name">{t.name}</div>
                <div className="meta">
                  <span>
                    {t.members.length === 0
                      ? "Just you"
                      : `${t.members.length + 1} principals`}
                  </span>
                  <span>
                    {t.updatedAtMs
                      ? `Updated ${fmtRelative(t.updatedAtMs)}`
                      : "New"}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {showNew && (
        <NewTableDialog
          onClose={() => setShowNew(false)}
          onCreated={() => {
            setShowNew(false);
            refetch();
          }}
        />
      )}
    </main>
  );
}
