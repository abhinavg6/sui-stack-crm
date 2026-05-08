import type {
  AttachmentRef,
  CellValue,
  Column,
  ColumnType,
  TablePayload,
} from "@/lib/types";
import Cell from "./Cell";

interface Props {
  payload: TablePayload;
  tableId: string;
  updateCell: (rowId: string, colId: string, value: CellValue) => void;
  addRow: () => void;
  removeRow: (rowId: string) => void;
  /** Reserved for future inline-rename UI; kept on the prop surface so
   *  TablePage can hold the canonical mutator. */
  renameColumn: (colId: string, newName: string) => void;
  removeColumn: (colId: string) => void;
  onAttachmentUploaded: (a: AttachmentRef) => void;
  onAttachmentRemoved: (id: string) => void;
  onRequestAddColumn: () => void;
}

export default function Grid(props: Props) {
  const {
    payload,
    tableId,
    updateCell,
    addRow,
    removeRow,
    removeColumn,
    onAttachmentUploaded,
    onAttachmentRemoved,
    onRequestAddColumn,
  } = props;

  const columns = payload.schema.columns;
  // +1 trailing column for row actions
  const gridTemplate = `repeat(${columns.length}, minmax(180px, 1fr)) 120px`;

  return (
    <div className="grid">
      <div className="grid-header" style={{ gridTemplateColumns: gridTemplate }}>
        {columns.map((col) => (
          <div key={col.id} className="grid-cell-h" title={col.name}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              <ColumnGlyph type={col.type} /> {col.name}
            </span>
            <span className="col-type">
              <button
                className="btn ghost sm"
                title="Remove column"
                onClick={() => {
                  if (
                    window.confirm(
                      `Remove field "${col.name}"? Cell values in this field will be cleared on next commit.`,
                    )
                  ) {
                    removeColumn(col.id);
                  }
                }}
              >
                ✕
              </button>
            </span>
          </div>
        ))}
        <div className="grid-cell-h" style={{ justifyContent: "center" }}>
          <button
            className="btn ghost sm"
            title="Add field"
            onClick={onRequestAddColumn}
          >
            +
          </button>
        </div>
      </div>

      {payload.rows.map((row) => (
        <div
          key={row.id}
          className="grid-row"
          style={{ gridTemplateColumns: gridTemplate }}
        >
          {columns.map((col) => (
            <div className="grid-cell" key={col.id}>
              <Cell
                column={col}
                value={row.cells[col.id] ?? null}
                rowId={row.id}
                tableId={tableId}
                attachments={payload.attachmentIndex.filter(
                  (a) => a.rowId === row.id && a.colId === col.id,
                )}
                onChange={(v) => updateCell(row.id, col.id, v)}
                onAttachmentUploaded={onAttachmentUploaded}
                onAttachmentRemoved={onAttachmentRemoved}
              />
            </div>
          ))}
          <div className="grid-cell row-actions">
            <button
              className="btn sm danger"
              onClick={() => {
                if (
                  window.confirm(
                    "Delete this row? It'll be persisted on the next commit.",
                  )
                ) {
                  removeRow(row.id);
                }
              }}
              title="Delete row (persisted on next commit)"
            >
              Delete row
            </button>
          </div>
        </div>
      ))}

      <div className="add-row" onClick={addRow}>
        + New row
      </div>
    </div>
  );
}

function ColumnGlyph({ type }: { type: ColumnType }) {
  const map: Record<ColumnType, string> = {
    text: "Aa",
    number: "#",
    select: "▾",
    date: "📅",
    address: "⛓",
    attachment: "📎",
  };
  return (
    <span
      style={{
        display: "inline-block",
        marginRight: 6,
        color: "var(--text-subtle)",
      }}
    >
      {map[type]}
    </span>
  );
}
