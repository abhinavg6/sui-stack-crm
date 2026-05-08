import type { AttachmentRef, CellValue, Column } from "@/lib/types";
import AddressChip from "./AddressChip";
import AttachmentCell from "./AttachmentCell";

interface Props {
  column: Column;
  value: CellValue;
  rowId: string;
  tableId: string;
  attachments: AttachmentRef[];
  onChange: (v: CellValue) => void;
  onAttachmentUploaded: (a: AttachmentRef) => void;
  onAttachmentRemoved: (id: string) => void;
}

export default function Cell(props: Props) {
  const { column, value, onChange } = props;
  switch (column.type) {
    case "text":
      return (
        <input
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={column.placeholder ?? ""}
        />
      );
    case "number":
      return (
        <input
          type="number"
          value={(value as number | string) ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            onChange(v === "" ? null : Number(v));
          }}
        />
      );
    case "select":
      return (
        <select
          className="select-trigger"
          style={{ background: "transparent", border: "none", outline: "none" }}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">—</option>
          {(column.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    case "date":
      return (
        <input
          type="date"
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
        />
      );
    case "address":
      return (
        <AddressChip
          value={(value as string) ?? ""}
          onChange={(v) => onChange(v)}
        />
      );
    case "attachment":
      return (
        <AttachmentCell
          rowId={props.rowId}
          colId={column.id}
          tableId={props.tableId}
          attachments={props.attachments}
          onUploaded={props.onAttachmentUploaded}
          onRemoved={props.onAttachmentRemoved}
        />
      );
    default:
      return <span style={{ color: "var(--text-subtle)" }}>—</span>;
  }
}
