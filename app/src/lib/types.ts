// Domain types for the encrypted CRM payload + on-chain state.

export type ColumnType =
  | "text"
  | "number"
  | "select"
  | "date"
  | "address"
  | "attachment";

export interface Column {
  id: string;
  name: string;
  type: ColumnType;
  /** For `select`: the allowed options. Order is the display order. */
  options?: string[];
  /** Hint shown in empty cells. */
  placeholder?: string;
}

export interface Schema {
  columns: Column[];
}

/** Loose value type — concrete shape depends on the column type. */
export type CellValue =
  | string
  | number
  | null
  | undefined
  | {
      // Reserved shape for future linked-record columns.
      __ref: string;
    };

export interface Row {
  id: string;
  cells: Record<string, CellValue>;
  createdAt: number;
  updatedAt: number;
}

export interface AttachmentRef {
  /** Stable id within the table. */
  id: string;
  /** Row this attachment belongs to. */
  rowId: string;
  /** Column id the attachment belongs to (column type === "attachment"). */
  colId: string;
  /** Walrus blob id of the Seal-encrypted attachment bytes. */
  blobId: string;
  /** Original filename. */
  name: string;
  mime: string;
  size: number;
  createdAt: number;
}

/** The entire encrypted-on-Walrus payload of a table. */
export interface TablePayload {
  schemaVersion: 1;
  schema: Schema;
  rows: Row[];
  attachmentIndex: AttachmentRef[];
}

/** Lightweight summary of an on-chain Table object. */
export interface TableSummary {
  id: string;
  owner: string;
  name: string;
  kind: TableKind;
  members: string[];
  dataBlobId: string | null;
  /** Sui object id of the current Walrus Blob — used for extend-storage. */
  dataBlobObjectId: string | null;
  version: string;       // u64 → string
  createdAtMs: number;
  updatedAtMs: number;
}

export const TableKind = {
  Contacts: 0,
  Deals: 1,
  Partners: 2,
  Custom: 3,
} as const;
export type TableKind = (typeof TableKind)[keyof typeof TableKind];

export const KIND_LABELS: Record<TableKind, string> = {
  [TableKind.Contacts]: "Contacts",
  [TableKind.Deals]: "Deals",
  [TableKind.Partners]: "Partners",
  [TableKind.Custom]: "Custom",
};
