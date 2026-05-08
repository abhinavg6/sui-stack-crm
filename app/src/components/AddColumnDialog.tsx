import { useState } from "react";
import { nanoid } from "nanoid";

import type { Column, ColumnType } from "@/lib/types";

const COL_TYPE_LABELS: Record<ColumnType, string> = {
  text: "Text",
  number: "Number",
  select: "Single select",
  date: "Date",
  address: "Sui address",
  attachment: "File attachment",
};

interface Props {
  onClose: () => void;
  onAdd: (col: Column) => void;
}

/**
 * Dialog for adding a new field/column to the current table. The schema
 * lives inside the encrypted payload, so this is a local edit — it persists
 * on the next commit. New cells in this column read as empty for every
 * existing row until each row's value is filled in.
 */
export default function AddColumnDialog({ onClose, onAdd }: Props) {
  const [name, setName] = useState("New field");
  const [type, setType] = useState<ColumnType>("text");
  const [optionsRaw, setOptionsRaw] = useState("");

  return (
    <div className="scrim" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Add field</h2>
        </header>
        <div className="body">
          <p style={{ color: "var(--text-muted)", marginTop: 0, fontSize: 13 }}>
            Existing rows will show this field as empty. You can fill in values
            row by row, then commit to persist.
          </p>
          <div className="field">
            <label>Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="field">
            <label>Type</label>
            <select
              className="select"
              value={type}
              onChange={(e) => setType(e.target.value as ColumnType)}
            >
              {(Object.keys(COL_TYPE_LABELS) as ColumnType[]).map((t) => (
                <option key={t} value={t}>
                  {COL_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          {type === "select" && (
            <div className="field">
              <label>Options (one per line)</label>
              <textarea
                className="textarea"
                value={optionsRaw}
                onChange={(e) => setOptionsRaw(e.target.value)}
                placeholder={"Option 1\nOption 2"}
              />
            </div>
          )}
        </div>
        <footer>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!name.trim()}
            onClick={() => {
              const opts =
                type === "select"
                  ? optionsRaw
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : undefined;
              onAdd({
                id: nanoid(8),
                name: name.trim(),
                type,
                options: opts,
              });
            }}
          >
            Add field
          </button>
        </footer>
      </div>
    </div>
  );
}
