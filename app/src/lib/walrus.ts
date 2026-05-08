// Walrus client: store/retrieve encrypted blobs via the public HTTP API,
// plus a thin SDK wrapper for status reads and extend-blob transactions.
//
// Reference:
//  - https://docs.wal.app/docs/http-api/storing-blobs
//  - https://docs.wal.app/docs/http-api/reading-blobs
//  - https://docs.wal.app/docs/system-overview/public-aggregators-and-publishers

import { WalrusClient } from "@mysten/walrus";
import type { SuiJsonRpcClient as SuiClient } from "@mysten/sui/jsonRpc";
import type { Transaction } from "@mysten/sui/transactions";

import { config } from "./config";

// ---- HTTP API ----

interface PublisherStorage {
  id?: string;
  startEpoch?: number;
  endEpoch?: number;
  storageSize?: number | string;
}
interface PublisherBlobObject {
  id?: string;
  blobId?: string;
  storage?: PublisherStorage;
}
interface PublisherStoreResponse {
  newlyCreated?: {
    blobObject?: PublisherBlobObject;
    cost?: number | string;
  };
  alreadyCertified?: {
    blobId?: string;
    endEpoch?: number;
    event?: { txDigest?: string };
  };
}

export interface WalrusStoreResult {
  /** Content-address blob id (used for reads). */
  blobId: string;
  /** Sui object id of the Walrus `Blob` shared object (used for extend). */
  blobObjectId: string | null;
  /** Storage end epoch as reported by the publisher. */
  endEpoch: number | null;
}

/**
 * Upload bytes to the Walrus publisher. Pass `ownerAddress` so the publisher
 * transfers the resulting Blob object to that wallet — required if the user
 * later wants to extend storage from the same wallet.
 */
export async function walrusStore(
  bytes: Uint8Array,
  ownerAddress: string,
): Promise<WalrusStoreResult> {
  const url = new URL(`${config.walrus.publisher}/v1/blobs`);
  url.searchParams.set("epochs", String(config.walrus.epochs));
  url.searchParams.set("send_object_to", ownerAddress);

  const res = await fetch(url.toString(), { method: "PUT", body: bytes });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Walrus store failed (${res.status}): ${text || res.statusText}`,
    );
  }

  const json = (await res.json()) as PublisherStoreResponse;

  if (json.newlyCreated?.blobObject) {
    const obj = json.newlyCreated.blobObject;
    if (!obj.blobId) throw new Error("Walrus store: missing blobId");
    return {
      blobId: obj.blobId,
      blobObjectId: obj.id ?? null,
      endEpoch: obj.storage?.endEpoch ?? null,
    };
  }
  if (json.alreadyCertified?.blobId) {
    // Content-deduped against an existing blob — we have the blob id and an
    // end epoch, but the existing object is owned by whoever uploaded it
    // first, so we can't extend it from this wallet.
    return {
      blobId: json.alreadyCertified.blobId,
      blobObjectId: null,
      endEpoch: json.alreadyCertified.endEpoch ?? null,
    };
  }
  throw new Error("Walrus store: unexpected response shape");
}

/** Fetch raw bytes for a blob id from a Walrus aggregator. */
export async function walrusRead(blobId: string): Promise<Uint8Array> {
  const url = `${config.walrus.aggregator}/v1/blobs/${blobId}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Walrus read failed (${res.status}) for ${blobId}: ${res.statusText}`,
    );
  }
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

// ---- SDK wrapper (used for status + extend) ----

let _walrus: WalrusClient | null = null;
let _walrusKeyClient: SuiClient | null = null;

function getWalrusClient(suiClient: SuiClient): WalrusClient {
  if (_walrus && _walrusKeyClient === suiClient) return _walrus;
  _walrus = new WalrusClient({
    network: config.network === "mainnet" ? "mainnet" : "testnet",
    // dapp-kit's SuiJsonRpcClient satisfies Walrus's ClientWithCoreApi at
    // runtime; cast through unknown to bridge the type peer-dep.
    suiClient: suiClient as unknown as ConstructorParameters<
      typeof WalrusClient
    >[0]["suiClient"],
  });
  _walrusKeyClient = suiClient;
  return _walrus;
}

export interface WalrusBlobStatus {
  endEpoch: number | null;
  currentEpoch: number | null;
}

/** Fetch current end epoch for a blob (and the current Walrus epoch). */
export async function walrusGetStatus(
  suiClient: SuiClient,
  blobId: string,
): Promise<WalrusBlobStatus> {
  const client = getWalrusClient(suiClient);
  try {
    const [status, sys] = await Promise.all([
      client.getVerifiedBlobStatus({ blobId }),
      client.systemState().catch(() => null),
    ]);
    let endEpoch: number | null = null;
    if (status && (status as { type?: string }).type === "permanent") {
      endEpoch = (status as unknown as { endEpoch: number }).endEpoch;
    }
    return {
      endEpoch,
      currentEpoch: sys?.committee?.epoch ?? null,
    };
  } catch {
    return { endEpoch: null, currentEpoch: null };
  }
}

/** Build a Sui transaction that extends a Walrus blob's storage by N epochs. */
export async function walrusBuildExtendTx(args: {
  suiClient: SuiClient;
  blobObjectId: string;
  epochs: number;
}): Promise<Transaction> {
  const client = getWalrusClient(args.suiClient);
  // SDK 1.x returns a Promise here — must await before handing to dapp-kit.
  return await client.extendBlobTransaction({
    blobObjectId: args.blobObjectId,
    epochs: args.epochs,
  });
}
