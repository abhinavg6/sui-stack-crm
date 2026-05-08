// SuiNS reverse-resolution + light on-chain enrichment for address chips.
//
// We use the public SuiNS resolution helper exposed by `SuiClient`.
// Enrichment intentionally stays *light* per the prototype scope:
//   - last activity timestamp (most recent tx)
//   - rough txn count
//   - owned-objects count
//
// All endpoints are RPC reads, no extra services needed.

import type { SuiJsonRpcClient as SuiClient } from "@mysten/sui/jsonRpc";

export interface AddressEnrichment {
  address: string;
  suins: string | null;
  lastActivityMs: number | null;
  txnCount: number | null;
  ownedObjectCount: number | null;
}

const cache = new Map<string, Promise<AddressEnrichment>>();

export function enrichAddress(
  client: SuiClient,
  address: string,
): Promise<AddressEnrichment> {
  if (cache.has(address)) return cache.get(address)!;
  const p = enrichAddressInner(client, address).catch((err) => {
    cache.delete(address);
    throw err;
  });
  cache.set(address, p);
  return p;
}

async function enrichAddressInner(
  client: SuiClient,
  address: string,
): Promise<AddressEnrichment> {
  const [suins, recentTxs, ownedObjects] = await Promise.all([
    resolveSuiNS(client, address),
    client
      .queryTransactionBlocks({
        filter: { FromAddress: address },
        limit: 1,
        order: "descending",
        options: { showInput: false, showEffects: false },
      })
      .catch(() => ({ data: [] as Array<{ timestampMs?: string | null }>, hasNextPage: false })),
    client
      .getOwnedObjects({ owner: address, limit: 50 })
      .catch(() => ({ data: [], hasNextPage: false })),
  ]);

  const lastTs = recentTxs.data[0]?.timestampMs;

  // Approximate txn count by paging once with a higher limit. For real
  // dashboards you'd want a proper indexer; this is intentionally light.
  let txnCount: number | null = null;
  try {
    const fewer = await client.queryTransactionBlocks({
      filter: { FromAddress: address },
      limit: 50,
      order: "descending",
    });
    txnCount = fewer.hasNextPage ? 50 : fewer.data.length;
  } catch {
    txnCount = null;
  }

  return {
    address,
    suins,
    lastActivityMs: lastTs ? Number(lastTs) : null,
    txnCount,
    ownedObjectCount: ownedObjects.data.length,
  };
}

async function resolveSuiNS(
  client: SuiClient,
  address: string,
): Promise<string | null> {
  // SuiClient exposes `resolveNameServiceNames(address)` on Sui Testnet/Mainnet.
  try {
    const res = await client.resolveNameServiceNames({
      address,
      limit: 1,
    });
    return res.data?.[0] ?? null;
  } catch {
    return null;
  }
}
