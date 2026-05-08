// Sui helpers: build PTBs against the deployed Move package + index events to
// surface the user's tables.

// In @mysten/sui 2.x the client was renamed to `SuiJsonRpcClient` and moved
// to `@mysten/sui/jsonRpc`. Alias it so the rest of the codebase keeps using
// the familiar `SuiClient` name.
import type {
  SuiJsonRpcClient as SuiClient,
  SuiObjectResponse,
} from "@mysten/sui/jsonRpc";
import { Transaction } from "@mysten/sui/transactions";

// Stable system object id — hardcoded to avoid SDK-version churn.
const SUI_CLOCK_OBJECT_ID = "0x6";

import { config } from "./config";
import { TableKind, type TableSummary } from "./types";

const target = (fn: string) => `${config.packageId}::table::${fn}`;

// ---- transactions ----

export function txCreateTable(args: { name: string; kind: TableKind }) {
  const tx = new Transaction();
  tx.moveCall({
    target: target("create_table"),
    arguments: [
      tx.pure.vector("u8", Array.from(new TextEncoder().encode(args.name))),
      tx.pure.u8(args.kind),
      tx.object(SUI_CLOCK_OBJECT_ID),
    ],
  });
  return tx;
}

export function txSave(args: {
  tableId: string;
  newBlobId: string;
  newBlobObjectId: string;
  expectedVersion: bigint;
}) {
  const tx = new Transaction();
  tx.moveCall({
    target: target("save"),
    arguments: [
      tx.object(args.tableId),
      tx.pure.vector("u8", Array.from(new TextEncoder().encode(args.newBlobId))),
      tx.pure.address(args.newBlobObjectId),
      tx.pure.u64(args.expectedVersion),
      tx.object(SUI_CLOCK_OBJECT_ID),
    ],
  });
  return tx;
}

export function txAddMember(args: { tableId: string; member: string }) {
  const tx = new Transaction();
  tx.moveCall({
    target: target("add_member"),
    arguments: [
      tx.object(args.tableId),
      tx.pure.address(args.member),
      tx.object(SUI_CLOCK_OBJECT_ID),
    ],
  });
  return tx;
}

export function txRemoveMember(args: { tableId: string; member: string }) {
  const tx = new Transaction();
  tx.moveCall({
    target: target("remove_member"),
    arguments: [
      tx.object(args.tableId),
      tx.pure.address(args.member),
      tx.object(SUI_CLOCK_OBJECT_ID),
    ],
  });
  return tx;
}

/** Owner-only: destroy the on-chain Table object. */
export function txDeleteTable(args: { tableId: string }) {
  const tx = new Transaction();
  tx.moveCall({
    target: target("delete_table"),
    arguments: [tx.object(args.tableId), tx.object(SUI_CLOCK_OBJECT_ID)],
  });
  return tx;
}

// ---- queries ----

export async function fetchTableSummary(
  client: SuiClient,
  tableId: string,
): Promise<TableSummary> {
  const res: SuiObjectResponse = await client.getObject({
    id: tableId,
    options: { showContent: true, showType: true },
  });
  if (res.error || !res.data) {
    throw new Error(`Table ${tableId} not found: ${JSON.stringify(res.error)}`);
  }
  const content = res.data.content;
  if (!content || content.dataType !== "moveObject") {
    throw new Error("Unexpected object content type");
  }
  const f = content.fields as Record<string, unknown>;
  const dataBlobId = parseOptionString(f.data_blob_id);
  const dataBlobObjectId = parseOptionString(f.data_blob_object_id);
  return {
    id: tableId,
    owner: String(f.owner),
    name: String(f.name),
    kind: Number(f.kind) as TableKind,
    members: ((f.members as string[]) ?? []).map(String),
    dataBlobId,
    dataBlobObjectId,
    version: String(f.version ?? "0"),
    createdAtMs: Number(f.created_at_ms ?? 0),
    updatedAtMs: Number(f.updated_at_ms ?? 0),
  };
}

/**
 * Parse a Sui RPC Option<String> field. The shape varies across sui-SDK
 * versions:
 *   - sui 1.x JSON-RPC:        { vec: ["..."] } / { vec: [] }
 *   - sui 2.x JSON-RPC:        "..." / null
 *   - some older nested forms: { Some: "..." }
 */
function parseOptionString(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === "string") return v;
  if (typeof v === "object") {
    const o = v as { vec?: unknown[]; Some?: unknown };
    if (Array.isArray(o.vec)) {
      return o.vec.length > 0 ? String(o.vec[0]) : null;
    }
    if (o.Some !== undefined && o.Some !== null) return String(o.Some);
  }
  return null;
}

// ---- event-based discovery ----

interface CreatedEvent {
  id: string;
  owner: string;
  name: string;
  kind: number;
  created_at_ms: string;
}
interface MemberAddedEvent {
  table_id: string;
  member: string;
  by: string;
  ts_ms: string;
}
interface SavedEvent {
  table_id: string;
  by: string;
  version: string;
  blob_id: string;
  ts_ms: string;
}

export interface SavedHistoryEntry {
  by: string;
  version: number;
  blobId: string;
  tsMs: number;
}

/**
 * Returns table ids the user owns (via TableCreated) or has been added to
 * (via MemberAdded). Deduped, ordered most-recent-first.
 */
export async function fetchUserTableIds(
  client: SuiClient,
  user: string,
): Promise<string[]> {
  const [created, joined] = await Promise.all([
    client.queryEvents({
      query: {
        MoveEventType: `${config.packageId}::table::TableCreated`,
      },
      limit: 50,
      order: "descending",
    }),
    client.queryEvents({
      query: {
        MoveEventType: `${config.packageId}::table::MemberAdded`,
      },
      limit: 200,
      order: "descending",
    }),
  ]);

  const ids = new Set<string>();
  for (const e of created.data) {
    const p = e.parsedJson as CreatedEvent;
    if (p.owner === user) ids.add(p.id);
  }
  for (const e of joined.data) {
    const p = e.parsedJson as MemberAddedEvent;
    if (p.member === user) ids.add(p.table_id);
  }
  return Array.from(ids);
}

export async function fetchTableHistory(
  client: SuiClient,
  tableId: string,
): Promise<SavedHistoryEntry[]> {
  const res = await client.queryEvents({
    query: { MoveEventType: `${config.packageId}::table::TableSaved` },
    limit: 200,
    order: "descending",
  });
  return res.data
    .map((e) => e.parsedJson as SavedEvent)
    .filter((p) => p.table_id === tableId)
    .map((p) => ({
      by: p.by,
      version: Number(p.version),
      blobId: p.blob_id,
      tsMs: Number(p.ts_ms),
    }));
}

