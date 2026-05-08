# Stack CRM

**A small-team CRM where the team — not the vendor — owns the data.** Built end-to-end on Sui Stack: customer records are encrypted in the browser with [Seal](https://seal-docs.wal.app/), stored as content-addressed blobs on [Walrus](https://docs.wal.app/), and access-controlled by a shared object on [Sui](https://docs.sui.io/). There is no operator with read access. Not the Walrus publisher, not the Seal key-server committee, not Mysten, not the team that wrote this app. Only the wallets explicitly listed as principals on a table can decrypt and write.

That's a meaningfully different trust model from the way teams use traditional CRMs today. With Salesforce, HubSpot, Attio, Affinity, Pipedrive, or any of their peers, the operator can technically read every contact, every deal, every note. The contract says they won't, but the architecture says they can. Here, the architecture says they can't — your customer data lives encrypted on a public storage network and is gated by an on-chain ACL you control. If this app's authors or the Walrus operators disappear tomorrow, the data is still there, still encrypted to the same wallets, still readable through the SDKs.

In its current form the prototype lets you:

- Spin up CRM tables from preset bases (Contacts, Deals, Partners) or an empty Custom one.
- Add custom fields of common types — text, number, single-select, date, Sui address, file attachment — and any principal on the table can do it.
- Invite teammates by Sui address as principals on a per-table ACL; one transaction grants read + write.
- Edit rows locally and explicitly **Commit & Encrypt** — re-encrypts the payload, uploads ciphertext to Walrus, records the new blob id on Sui, with each step visible in the UI.
- Drop files into rows; each one becomes its own Seal-encrypted Walrus blob, decrypted on click.
- Auto-resolve SuiNS names for Sui addresses, with light on-chain enrichment (last activity, recent txn count, owned-object count).
- See the full commit history of a table as on-chain transactions.
- Extend the Walrus storage period of a table by additional epochs as it approaches expiry.
- Permanently delete a table you own.

## Why this is more than an Airtable clone

- **Commit, not autosave.** A "Commit & Encrypt" flow visibly walks through Seal → Walrus → Sui, so the trust model is legible rather than hidden behind a save indicator.
- **Versions = transactions.** A Versions drawer enumerates past commits with on-chain links — replacing invisible revision history with verifiable on-chain provenance.
- **Two cell archetypes.** Text cells and File cells get distinct visual grammar. File cells encrypt each upload as its own Seal blob on Walrus; downloads decrypt on click with the stack steps shown.
- **Members as principals.** The members panel uses Sphere/Vaquita's "principals" vocabulary — adding a principal is a single Sui transaction that immediately grants Seal decryption rights.
- **Address as a first-class column type.** Auto-resolves SuiNS, with a popover that surfaces a few light enrichment signals (last activity, txn count, owned objects).
- **Trust badge in the title bar.** Always-visible E2E · Seal · Walrus · Sui chip explains the trust model in two sentences on hover.

## Adapting this for a small-team CRM in production

The substrate this prototype builds on is enough that a 2–10-person group — a founding team, a small fund, a research collective, a privacy-conscious BD function — could realistically run their actual customer/partner tracking on it without a SaaS account. The sovereignty story is already wired up:

- **You own your data.** It's encrypted in the browser before anything leaves; nobody outside the principal list can read it. There is no operator with privileged access.
- **You can leave anytime.** Walrus blobs are content-addressed and readable from any aggregator; the access policy is in a Sui object you control. A short script can dump everything to JSON.
- **You pay your own way.** Each write spends SUI (gas) and WAL (storage) from the wallet that initiated it — no per-seat subscription, no usage tier.

To turn the prototype into something a small team would adopt as their actual CRM, three additions would do most of the heavy lifting:

1. **Saved views per principal — filter, sort, group.** Airtable's "view" concept: same underlying data, different lenses, persisted per user. The data layer doesn't change at all; views are a UI overlay over the existing payload (or a small per-principal preferences blob). This is the single biggest day-to-day usability gap and it's pure frontend work — roughly a week for a polished version.

2. **Per-row sharing.** Today the Seal access policy is table-level: every principal sees every row. In real CRM use you often want to share *one row* with a partner without exposing the rest. This is a real architectural lift — each row would need its own Seal identity (or a row-group identity), `seal_approve` would gain a per-row ACL check, and the encryption layout shifts from one-blob-per-table to one-blob-per-row. Worth doing if "share this segment with a partner" becomes a recurring need.

3. **Encrypted activity timeline per row.** A small append-only log of notes, call summaries, and meeting recaps tied to a contact or deal — typically the highest-value reason a small team picks a CRM at all. Implementation-wise: each entry is a tiny Seal-encrypted Walrus blob keyed by `<tableId>:row:<rowId>:log:<entryId>`, indexed off the row, paginated on read. A few days of work, and the privacy properties carry over for free.

## What this isn't trying to be

This is **not** a replacement for Salesforce, HubSpot, Attio, Affinity, or Pipedrive — and it's deliberately not pretending to be. Real CRMs ship with email and calendar integrations and automatic activity capture; sales-stage workflows, automation rules, approvals, and role-based dashboards; reporting and forecasting; AI-assisted note-taking and outreach; data-source enrichment from Clearbit-style providers, LinkedIn sync, intent signals; multi-currency, multi-region, audit, and compliance machinery. Those features represent person-years of product work, and they're the right answer for revenue orgs at scale.

All of that *is* buildable on this same substrate — the encryption-and-ACL layer doesn't get in the way of integrations or workflows. But the moment you want a meaningful subset of those features you're back to building a real product, not a weekend prototype. The bet here is that a small team genuinely doesn't need most of it. They need a clean, shared, durable place to keep customer and partner records that the team agrees on, with a credible privacy model that holds up to scrutiny. That's the slice this app is sized for.

## Architecture

```
  Browser (React + Vite SPA)
  ├── @mysten/dapp-kit          ── wallet connection, sign/execute txs
  ├── @mysten/seal              ── client-side encrypt + MPC-mode decrypt
  ├── @mysten/walrus / HTTP API ── encrypted blob upload & download
  └── @mysten/sui               ── SuiClient, PTBs, event queries
                  │
                  ├── Sui Testnet  (this app's published Move package)
                  │   crm::table::Table   ── one shared object per table
                  │   crm::table::seal_approve  ── ACL gate for Seal
                  │
                  ├── Walrus Testnet (public publisher + aggregator)
                  │   one blob per encrypted table payload
                  │   one blob per encrypted attachment
                  │
                  └── Seal Testnet (verified MPC committee + aggregator)
```

### Move package — `move/crm`

A single module `crm::table` defining:

- `Table` — a shared object holding `owner`, `members: vector<address>`, `data_blob_id`, `version`, name and kind.
- `create_table` / `rename` / `add_member` / `remove_member` — owner-gated mutations.
- `save(table, new_blob_id, expected_version, …)` — owner or member; bumps version with optimistic concurrency.
- `seal_approve(id, table, ctx)` — Seal access policy. Approves if `id` starts with the table's object id (namespacing) and the sender is the owner or a member.
- Events `TableCreated`, `MemberAdded`, `MemberRemoved`, `TableSaved` — used by the SPA to discover tables and render version history without an external indexer.

### Encryption layout

- **Table payload** — one Walrus blob per table, JSON-serialised and Seal-encrypted under identity `<tableId>:data`.
- **Attachments** — each file is its own Seal blob under `<tableId>:att:<attachmentId>`. Files are uploaded once per add, so committing the table doesn't churn attachment storage.

### Save flow (committing edits)

```
encrypt(localPayload)  ──►  walrusStore  ──►  blob_id
                                              │
                          tx_save(table, blob_id, expectedVersion)  ──► Sui
                                              │
                                  TableSaved event emitted
```

If `expectedVersion` doesn't match `Table.version`, the tx aborts with `EVersionMismatch`. The SPA catches that, refreshes, and asks the user to re-apply their edits.

## Repository layout

```
sui-stack-crm/
├── move/crm/                  Move package
│   ├── Move.toml
│   └── sources/table.move
├── app/                       Vite + React SPA
│   ├── package.json
│   ├── vite.config.ts
│   ├── tsconfig.json
│   ├── index.html
│   ├── .env.example           copy to .env.local
│   └── src/
│       ├── main.tsx           providers
│       ├── App.tsx            top-bar + routing
│       ├── styles/global.css
│       ├── lib/
│       │   ├── config.ts      env config
│       │   ├── types.ts       shared domain types
│       │   ├── presets.ts     Contacts/Deals/Partners + demo seeds
│       │   ├── walrus.ts      HTTP API for blobs
│       │   ├── seal.ts        Seal SDK wrapper
│       │   ├── sui.ts         PTBs + event queries
│       │   ├── suins.ts       reverse-resolution + light enrichment
│       │   └── utils.ts       short addr, fmt helpers
│       ├── hooks/
│       │   ├── useSealSession.ts  cached signed SessionKey
│       │   └── useToast.tsx
│       └── components/
│           ├── HomePage.tsx       My Tables list
│           ├── NewTableDialog.tsx preset picker + initial commit
│           ├── TablePage.tsx      orchestrator: load, edit, commit
│           ├── Grid.tsx           editable grid + add column
│           ├── Cell.tsx           switch over column types
│           ├── AddressChip.tsx    SuiNS-aware chip + enrichment popover
│           ├── AttachmentCell.tsx encrypted file uploads + preview drawer
│           ├── MembersDialog.tsx  principal management
│           ├── CommitModal.tsx    three-step commit progress
│           └── VersionsDrawer.tsx on-chain commit history
└── README.md
```

## Prerequisites

1. **Sui CLI** ≥ 1.42 — for publishing the Move package. Set it to Testnet:
   ```bash
   sui client switch --env testnet
   sui client faucet      # request test SUI
   ```
2. **Node.js** ≥ 20 and **pnpm** or **npm**.
3. A Sui wallet extension (Sui Wallet, Suiet, etc.) connected to **Testnet**.

> **Funding your wallet (Testnet).** Every write — creating a table, committing changes, attaching a file, adding a member — is a transaction your wallet pays for, in two assets:
> - **SUI** for gas. Get test SUI from the [Sui Testnet faucet](https://faucet.sui.io).
> - **WAL** for Walrus storage. Get test WAL from the [Walrus Testnet faucet](https://docs.wal.app/usage/web-tools.html).
>
> They're test tokens, not real money. The amounts per write are small.

## 1. Publish the Move package

From the repo root:

```bash
cd move/crm
sui client publish --gas-budget 200000000
```

Note the `Published Object → packageId` from the output — it's the value you'll set as `VITE_PACKAGE_ID`.

## 2. Configure the app

```bash
cd ../../app
cp .env.example .env.local
```

Edit `.env.local`:

- `VITE_PACKAGE_ID` — paste the package id from step 1.
- `VITE_WALRUS_PUBLISHER` / `VITE_WALRUS_AGGREGATOR` — defaults are Mysten's public Testnet endpoints. If they're rate-limited, pick another operator from <https://docs.wal.app/docs/system-overview/public-aggregators-and-publishers>.
- `VITE_SEAL_MPC_OBJECT_ID` — the Sui object id of the verified Seal MPC committee on Testnet.
- `VITE_SEAL_MPC_AGGREGATOR` — the aggregator URL the client talks to for that committee.

  Both come from the verified-MPC entry on <https://seal-docs.wal.app/Pricing#verified-decentralized-key-servers>. The client uses MPC mode (single committee, threshold = 1) — the committee internally runs the MPC protocol.

## 3. Run the app

```bash
npm install
npm run dev
```

Open http://localhost:5173, connect your Sui wallet (set to Testnet), and create your first table. Toggling "Load demo data" on a Contacts/Deals/Partners base gives you populated screenshots immediately.

## Demo flow (for a recording)

1. **New table → Contacts → Load demo data → Create.** The dialog walks through the four steps: create on Sui, encrypt locally, upload to Walrus, record on Sui.
2. **Open the table.** Title bar carries the trust badge; status bar in the footer shows the stack pills.
3. **Edit a few rows.** Banner appears: "N unsaved changes — they live only in your browser until you commit."
4. **Click an address chip.** SuiNS resolves and the popover surfaces last-activity / counters via the Sui RPC — no extra services required.
5. **Drop a file into a File cell.** The file gets its own Seal-encrypted Walrus blob; the table payload is unaffected until you commit.
6. **Commit & Encrypt.** Modal walks through the three steps live.
7. **Add a principal.** Switch to the second wallet (or have a teammate) and the table appears on their My Tables; opening it triggers Seal decryption with the new ACL.
8. **Versions drawer.** Past commits with on-chain links.

## Known TODOs / loose ends

- **Walrus blob lifecycle.** Fresh blobs are stored for `VITE_WALRUS_EPOCHS` epochs and the blob object is transferred to the table owner so they can extend storage from the Members → Storage section. Old/superseded blobs aren't garbage-collected explicitly — they just expire when their epochs run out.
- **Conflict resolution.** Optimistic concurrency rejects a stale commit; the prototype tells the user to refresh and re-apply. Real merging would require row-level CRDT or three-way diff UI.
- **SuiNS forward resolution for member adds.** Already wired (Members dialog accepts `name.sui` and resolves to address) — but caching is minimal.
- **Linked-record / formula columns.** Out of v1 scope.
- **No offline support.** Decryption requires both Walrus reachability and Seal MPC reachability.

## Verifying the Move module

A quick local smoke test:

```bash
cd move/crm
sui move build
sui move test       # (if you add tests under sources/tests/)
```

## Related context

This prototype is a public-Sui showcase of the encryption + ACL pattern that inspires Sui Spheres / Vaquita. It's deliberately built directly on public Sui Testnet (no Sphere node), but the principal vocabulary, role-based-access pattern, and explicit "controlled visibility" framing all map cleanly onto a Sphere when one is available.
