import "@mysten/dapp-kit/dist/index.css";
import "./styles/global.css";

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  SuiClientProvider,
  WalletProvider,
  createNetworkConfig,
} from "@mysten/dapp-kit";

import App from "./App";
import { ToastProvider } from "./hooks/useToast";

// Public Sui fullnode endpoints. Stable URLs — no need to import a helper.
const FULLNODES = {
  testnet: "https://fullnode.testnet.sui.io:443",
  mainnet: "https://fullnode.mainnet.sui.io:443",
  devnet: "https://fullnode.devnet.sui.io:443",
} as const;

const { networkConfig } = createNetworkConfig({
  testnet: { url: FULLNODES.testnet },
  mainnet: { url: FULLNODES.mainnet },
  devnet: { url: FULLNODES.devnet },
});

const network =
  (import.meta.env.VITE_SUI_NETWORK as
    | "testnet"
    | "mainnet"
    | "devnet"
    | undefined) ?? "testnet";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <SuiClientProvider networks={networkConfig} defaultNetwork={network}>
        <WalletProvider autoConnect>
          <ToastProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </ToastProvider>
        </WalletProvider>
      </SuiClientProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
