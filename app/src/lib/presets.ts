// CRM preset bases. Each preset starts the user with a sensible schema; they
// can add custom columns afterwards. Demo seeds attached so a fresh wallet
// has populated screenshots immediately.

import { TableKind, type TablePayload, type Schema, type Row } from "./types";
import { nanoid } from "nanoid";

export interface Preset {
  kind: TableKind;
  label: string;
  description: string;
  schema: Schema;
  demoRows: () => Row[];
}

const now = () => Date.now();

const contactsSchema: Schema = {
  columns: [
    { id: "name", name: "Name", type: "text", placeholder: "Full name" },
    { id: "address", name: "Sui Address", type: "address" },
    { id: "twitter", name: "X / Twitter", type: "text", placeholder: "@handle" },
    { id: "telegram", name: "Telegram", type: "text", placeholder: "@handle" },
    {
      id: "stage",
      name: "Stage",
      type: "select",
      options: ["Lead", "Engaged", "Active", "Dormant"],
    },
    { id: "owner", name: "Owner", type: "text", placeholder: "Team member" },
    { id: "notes", name: "Notes", type: "text" },
    { id: "files", name: "Files", type: "attachment" },
  ],
};

const dealsSchema: Schema = {
  columns: [
    { id: "title", name: "Deal", type: "text", placeholder: "What's the deal?" },
    { id: "counterparty", name: "Counterparty", type: "text" },
    { id: "address", name: "Counterparty Address", type: "address" },
    { id: "amount", name: "Amount (USD)", type: "number" },
    {
      id: "stage",
      name: "Stage",
      type: "select",
      options: ["Discovery", "Proposal", "Term Sheet", "Closed-won", "Closed-lost"],
    },
    { id: "close_date", name: "Target Close", type: "date" },
    { id: "owner", name: "Owner", type: "text" },
    { id: "docs", name: "Term Sheets / Docs", type: "attachment" },
  ],
};

const partnersSchema: Schema = {
  columns: [
    { id: "name", name: "Partner", type: "text" },
    { id: "address", name: "Partner Address", type: "address" },
    { id: "category", name: "Category", type: "select", options: ["Wallet", "Infra", "Protocol", "Application", "Media"] },
    { id: "status", name: "Status", type: "select", options: ["Prospect", "Active", "Paused"] },
    { id: "since", name: "Active Since", type: "date" },
    { id: "owner", name: "Owner", type: "text" },
    { id: "notes", name: "Notes", type: "text" },
    { id: "files", name: "Agreements", type: "attachment" },
  ],
};

const customSchema: Schema = {
  columns: [
    { id: "title", name: "Title", type: "text" },
    { id: "address", name: "Address", type: "address" },
    { id: "notes", name: "Notes", type: "text" },
    { id: "files", name: "Files", type: "attachment" },
  ],
};

// Sample addresses kept short and obviously-fake (zero-padded patterns) so
// demo data isn't mistaken for live wallets.
const FAKE_ADDRS = [
  "0x1111111111111111111111111111111111111111111111111111111111111111",
  "0x2222222222222222222222222222222222222222222222222222222222222222",
  "0x3333333333333333333333333333333333333333333333333333333333333333",
  "0x4444444444444444444444444444444444444444444444444444444444444444",
  "0x5555555555555555555555555555555555555555555555555555555555555555",
  "0x6666666666666666666666666666666666666666666666666666666666666666",
  "0x7777777777777777777777777777777777777777777777777777777777777777",
];

function row(cells: Record<string, string | number | null>): Row {
  return {
    id: nanoid(10),
    cells,
    createdAt: now(),
    updatedAt: now(),
  };
}

const contactsDemo = (): Row[] => [
  row({
    name: "Alex Rivera",
    address: FAKE_ADDRS[0],
    twitter: "@arivera",
    telegram: "@arivera",
    stage: "Active",
    owner: "Mei",
    notes: "Repeat trader; intro'd via Devcon SF.",
  }),
  row({
    name: "Priya Shankar",
    address: FAKE_ADDRS[1],
    twitter: "@priyas",
    telegram: "",
    stage: "Engaged",
    owner: "Jordan",
    notes: "Asked about Walrus pricing for archival.",
  }),
  row({
    name: "Tomás Bergman",
    address: FAKE_ADDRS[2],
    twitter: "@tbergman",
    telegram: "@tbergman",
    stage: "Lead",
    owner: "Mei",
    notes: "Researcher at a node operator, exploring Seal.",
  }),
  row({
    name: "Yuki Tan",
    address: FAKE_ADDRS[3],
    twitter: "@yukitan",
    telegram: "",
    stage: "Dormant",
    owner: "Sam",
    notes: "Open question about cross-Sphere bridging.",
  }),
  row({
    name: "Kemi Adesanya",
    address: FAKE_ADDRS[4],
    twitter: "@kemia",
    telegram: "@kemia",
    stage: "Active",
    owner: "Sam",
    notes: "Lead engineer at a fintech we onboarded last quarter.",
  }),
];

const dealsDemo = (): Row[] => [
  row({
    title: "Series Seed — Lattice",
    counterparty: "Lattice Labs",
    address: FAKE_ADDRS[5],
    amount: 1500000,
    stage: "Term Sheet",
    close_date: "2026-06-30",
    owner: "Mei",
  }),
  row({
    title: "Treasury yield swap",
    counterparty: "Atlas Treasury",
    address: FAKE_ADDRS[6],
    amount: 425000,
    stage: "Proposal",
    close_date: "2026-05-22",
    owner: "Jordan",
  }),
  row({
    title: "Repo line — Bond Co",
    counterparty: "Bond Co Securities",
    address: FAKE_ADDRS[2],
    amount: 12_000_000,
    stage: "Discovery",
    close_date: "2026-08-15",
    owner: "Sam",
  }),
];

const partnersDemo = (): Row[] => [
  row({
    name: "Walrus Foundation",
    address: FAKE_ADDRS[0],
    category: "Infra",
    status: "Active",
    since: "2025-09-01",
    owner: "Mei",
    notes: "Primary storage layer.",
  }),
  row({
    name: "Suiet Wallet",
    address: FAKE_ADDRS[3],
    category: "Wallet",
    status: "Active",
    since: "2025-10-15",
    owner: "Jordan",
    notes: "Co-marketing on the privacy launch.",
  }),
  row({
    name: "Pyth Network",
    address: FAKE_ADDRS[4],
    category: "Infra",
    status: "Prospect",
    since: "",
    owner: "Sam",
    notes: "Pricing oracle for the deals base.",
  }),
];

export const PRESETS: Preset[] = [
  {
    kind: TableKind.Contacts,
    label: "Contacts",
    description: "People & wallets you engage with — leads, customers, partners.",
    schema: contactsSchema,
    demoRows: contactsDemo,
  },
  {
    kind: TableKind.Deals,
    label: "Deals",
    description: "Opportunities and trades through their lifecycle.",
    schema: dealsSchema,
    demoRows: dealsDemo,
  },
  {
    kind: TableKind.Partners,
    label: "Partners",
    description: "Ecosystem relationships, agreements, and active integrations.",
    schema: partnersSchema,
    demoRows: partnersDemo,
  },
  {
    kind: TableKind.Custom,
    label: "Custom",
    description: "Empty base — add your own columns.",
    schema: customSchema,
    demoRows: () => [],
  },
];

export function emptyPayload(schema: Schema): TablePayload {
  return {
    schemaVersion: 1,
    schema,
    rows: [],
    attachmentIndex: [],
  };
}

export function presetByKind(kind: TableKind): Preset {
  return PRESETS.find((p) => p.kind === kind) ?? PRESETS[3];
}
