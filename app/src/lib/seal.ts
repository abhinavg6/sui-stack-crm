// Seal client wrapper — MPC mode.
//
// References:
//  - https://seal-docs.wal.app/UsingSeal
//  - https://seal-docs.wal.app/ExamplePatterns (allowlist pattern in particular)
//  - https://seal-docs.wal.app/Pricing#verified-decentralized-key-servers
//
// MPC mode = a single committee object id and one aggregator URL fronting it.
// From the client's POV this is one server with threshold 1; the committee
// internally runs the MPC protocol for both encryption and decryption.
//
// Encryption identities are namespaced by table id so the on-chain
// `seal_approve` can verify a request belongs to that ACL:
//   - `<tableId>:data`              for the table payload
//   - `<tableId>:att:<attachmentId>` for each attachment
// `seal_approve` checks the identity bytes start with its object id.

import { SealClient, SessionKey } from "@mysten/seal";
import type { SealCompatibleClient } from "@mysten/seal";
import type { SuiJsonRpcClient as SuiClient } from "@mysten/sui/jsonRpc";
import { Transaction } from "@mysten/sui/transactions";

import { config } from "./config";

/** Bridge: dapp-kit's SuiClient satisfies SealCompatibleClient at runtime. */
export function asSealCompatible(c: SuiClient): SealCompatibleClient {
  return c as unknown as SealCompatibleClient;
}

export type SealEncrypted = Uint8Array;

/** MPC mode = single committee object id + one aggregator URL, threshold 1. */
const MPC_THRESHOLD = 1;

// --- hex helpers (avoid SDK-version-specific imports) ---

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, "");
  if (clean.length % 2 !== 0) {
    throw new Error(`Bad hex string (odd length): ${hex}`);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let s = "0x";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s;
}

export function buildSealClient(suiClient: SuiClient): SealClient {
  return new SealClient({
    suiClient: asSealCompatible(suiClient),
    serverConfigs: [
      {
        objectId: config.seal.mpcObjectId,
        // MPC mode uses `aggregatorUrl` per server config in @mysten/seal 1.x.
        aggregatorUrl: config.seal.aggregatorUrl,
        weight: 1,
      },
    ],
    // We're pointing the SDK at a known committee URL, so don't ask it to
    // re-derive it from on-chain registration.
    verifyKeyServers: false,
  });
}

/** Build the Seal identity bytes for a (tableId, suffix) pair. */
export function sealIdentity(tableId: string, suffix: string): Uint8Array {
  const idBytes = hexToBytes(tableId);
  const suffixBytes = new TextEncoder().encode(`:${suffix}`);
  const out = new Uint8Array(idBytes.length + suffixBytes.length);
  out.set(idBytes, 0);
  out.set(suffixBytes, idBytes.length);
  return out;
}

/** Convenience: identity for the table payload. */
export function tableDataIdentity(tableId: string): Uint8Array {
  return sealIdentity(tableId, "data");
}

/** Convenience: identity for an attachment. */
export function attachmentIdentity(
  tableId: string,
  attachmentId: string,
): Uint8Array {
  return sealIdentity(tableId, `att:${attachmentId}`);
}

export async function sealEncrypt(args: {
  client: SealClient;
  tableId: string;
  identity: Uint8Array;
  data: Uint8Array;
}): Promise<SealEncrypted> {
  // @mysten/seal 1.x expects `id` as a hex string. The same bytes go into
  // `seal_approve` on the Move side via `tx.pure.vector("u8", …)`.
  const { encryptedObject } = await args.client.encrypt({
    threshold: MPC_THRESHOLD,
    packageId: config.packageId,
    id: bytesToHex(args.identity),
    data: args.data,
  });
  return encryptedObject;
}

/**
 * Decrypt a Seal-encrypted payload.
 *
 * Caller supplies a session key already authenticated via
 * `wallet.signPersonalMessage`. We build a `seal_approve` tx so the key
 * servers can verify the user is on this Table's ACL.
 */
export async function sealDecrypt(args: {
  client: SealClient;
  suiClient: SuiClient;
  sessionKey: SessionKey;
  tableId: string;
  identity: Uint8Array;
  data: Uint8Array;
}): Promise<Uint8Array> {
  const tx = new Transaction();
  tx.moveCall({
    target: `${config.packageId}::table::seal_approve`,
    arguments: [
      tx.pure.vector("u8", Array.from(args.identity)),
      tx.object(args.tableId),
    ],
  });
  const txBytes = await tx.build({
    client: args.suiClient,
    onlyTransactionKind: true,
  });

  return await args.client.decrypt({
    data: args.data,
    sessionKey: args.sessionKey,
    txBytes,
  });
}

export { SessionKey };
