// One signed Seal SessionKey per (address, package). Cached in-memory until
// it expires or the wallet disconnects.

import { useCallback, useRef } from "react";
import {
  useCurrentAccount,
  useSignPersonalMessage,
  useSuiClient,
} from "@mysten/dapp-kit";

import { asSealCompatible, SessionKey } from "@/lib/seal";
import { config } from "@/lib/config";

interface CacheEntry {
  key: SessionKey;
  expiresAt: number;
  ownerAddress: string;
}

const TTL_MIN = 30;

export function useSealSession() {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutateAsync: signPersonalMessage } = useSignPersonalMessage();
  const cache = useRef<CacheEntry | null>(null);

  const getSession = useCallback(async (): Promise<SessionKey> => {
    if (!account) throw new Error("Wallet not connected");

    const cached = cache.current;
    if (
      cached &&
      cached.ownerAddress === account.address &&
      cached.expiresAt > Date.now() + 30_000 &&
      !cached.key.isExpired()
    ) {
      return cached.key;
    }

    // SessionKey.create is the only public way to make one — the constructor
    // is private. It needs a SuiClient (used internally to verify the package
    // id when binding the signature) and returns a Promise.
    const sessionKey = await SessionKey.create({
      address: account.address,
      packageId: config.packageId,
      ttlMin: TTL_MIN,
      suiClient: asSealCompatible(suiClient),
    });

    // Wallet signs the personal message; signature is bound into the key.
    const message = sessionKey.getPersonalMessage();
    const { signature } = await signPersonalMessage({ message });
    await sessionKey.setPersonalMessageSignature(signature);

    cache.current = {
      key: sessionKey,
      ownerAddress: account.address,
      expiresAt: Date.now() + TTL_MIN * 60_000,
    };
    return sessionKey;
  }, [account, signPersonalMessage, suiClient]);

  const reset = useCallback(() => {
    cache.current = null;
  }, []);

  return { getSession, reset };
}
