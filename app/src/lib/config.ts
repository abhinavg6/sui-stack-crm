// Centralised env config.
//
// Vite injects `import.meta.env.*` at build time. We don't throw on missing
// values at module load — that would crash the whole React tree silently.
// Instead the app calls `validateConfig()` early and renders a helpful
// "Setup required" screen if anything is missing.

const PLACEHOLDERS = new Set([
  "0x0000000000000000000000000000000000000000000000000000000000000000",
  "https://seal-mpc-testnet.example/",
]);

function read(key: string, fallback = ""): string {
  const v = import.meta.env[key as keyof ImportMetaEnv] as string | undefined;
  if (v == null) return fallback;
  const t = v.trim();
  return t === "" ? fallback : t;
}

function isFilled(v: string): boolean {
  return v !== "" && !PLACEHOLDERS.has(v);
}

export const config = {
  network: (read("VITE_SUI_NETWORK", "testnet") as
    | "testnet"
    | "mainnet"
    | "devnet"),
  packageId: read("VITE_PACKAGE_ID"),
  walrus: {
    publisher: read(
      "VITE_WALRUS_PUBLISHER",
      "https://publisher.walrus-testnet.walrus.space",
    ),
    aggregator: read(
      "VITE_WALRUS_AGGREGATOR",
      "https://aggregator.walrus-testnet.walrus.space",
    ),
    epochs: Number(read("VITE_WALRUS_EPOCHS", "5")),
  },
  seal: {
    mpcObjectId: read("VITE_SEAL_MPC_OBJECT_ID"),
    aggregatorUrl: read("VITE_SEAL_MPC_AGGREGATOR"),
  },
  explorer: read("VITE_SUI_EXPLORER", "https://suiscan.xyz/testnet"),
};

export interface ConfigIssue {
  key: string;
  hint: string;
}

/** Returns the list of required values that aren't filled in (or are still on placeholders). */
export function validateConfig(): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  if (!isFilled(config.packageId)) {
    issues.push({
      key: "VITE_PACKAGE_ID",
      hint: "Paste the package id from `sui client publish` here.",
    });
  }
  if (!isFilled(config.seal.mpcObjectId)) {
    issues.push({
      key: "VITE_SEAL_MPC_OBJECT_ID",
      hint: "Object id of the verified Seal MPC committee on Testnet (see seal-docs.wal.app/Pricing).",
    });
  }
  if (!isFilled(config.seal.aggregatorUrl)) {
    issues.push({
      key: "VITE_SEAL_MPC_AGGREGATOR",
      hint: "Aggregator URL for the Seal MPC committee.",
    });
  }
  return issues;
}
