"use client";

// Pixel-for-pixel copy of the "AdobeStockTemplates_MetadataForm_Portal" Google Sheet
// (widths, heights, fonts, fills, borders and dropdowns read from the sheet itself).
import { useEffect, useRef, useState } from "react";
import { CATEGORIES, COLS, DISCLAIMERS, HEADER, HINTS, Issue, Row } from "@/lib/template-csv/metadata";

export type Col = (typeof COLS)[number];
export type Sel = { id: string; col: Col } | null;

export const SHEET_WIDTHS: Record<Col, number> = { A: 308, B: 308, C: 207, D: 207, E: 207, F: 207, G: 207, H: 207 };
const ROW_H = { head: 66, hint: 66, data: 140 };
const NUM_W = 46;
const CAT_NAME = Object.fromEntries(CATEGORIES.map((c) => [c.code, c.name]));

export function cellValue(r: Row, c: Col): string {
  switch (c) {
    case "A": return r.filename;
    case "B": return r.title;
    case "C": return r.category;
    case "D": return r.keywords.join(", ");
    case "E": return r.size;
    case "F": return r.colorspace;
    case "G": return r.pages;
    case "H": return r.disclaimer;
  }
}
export function cellPatch(c: Col, v: string): Partial<Row> {
  switch (c) {
    case "A": return { filename: v };
    case "B": return { title: v };
    case "C": return { category: v.trim() };
    case "D": return { keywords: v.split(",").map((k) => k.trim()).filter((k, i, a) => k || i === a.length - 1) };
    case "E": return { size: v };
    case "F": return { colorspace: v as Row["colorspace"] };
    case "G": return { pages: v };
    case "H": return { disclaimer: v };
  }
}

const DROPDOWN: Partial<Record<Col, { value: string; label: string }[]>> = {
  F: [{ value: "RGB", label: "RGB" }, { value: "CMYK", label: "CMYK" }],
  H: DISCLAIMERS.map((d) => ({ value: d, label: d })),
};

type GridProps = {
  rows: Row[];
  issues: Map<string, Issue[]>;
  sel: Sel;
  setSel: (s: Sel) => void;
  update: (id: string, patch: Partial<Row>) => void;
  removeRow: (id: string) => void;
  onBlurKeywords: (id: string) => void;
  empty: React.ReactNode;
  gridRef: React.RefObject<HTMLDivElement | null>;
  fit: boolean;
};

export function MetadataGrid({ rows, issues, sel, setSel, update, removeRow, onBlurKeywords, empty, gridRef, fit }: GridProps) {
  const [editing, setEditing] = useState<{ id: string; col: Col; draft: string } | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const [scale, setScale] = useState(1);

  // "Fit to screen": shrink the whole sheet so all 8 columns are visible at once.
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const full = NUM_W + COLS.reduce((n, c) => n + SHEET_WIDTHS[c], 0) + 2;
    const measure = () => setScale(fit ? Math.min(1, Math.max(0.55, (el.clientWidth - 2) / full)) : 1);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, gridRef]);

  useEffect(() => {
    if (editing && editor.current) {
      const el = editor.current; el.focus(); el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [editing?.id, editing?.col]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = () => {
    if (!editing) return;
    update(editing.id, cellPatch(editing.col, editing.draft));
    if (editing.col === "D") onBlurKeywords(editing.id);
    setEditing(null);
  };

  const move = (dr: number, dc: number) => {
    if (!sel) return;
    const ri = rows.findIndex((r) => r.id === sel.id);
    const ci = COLS.indexOf(sel.col);
    const nr = rows[Math.min(rows.length - 1, Math.max(0, ri + dr))];
    const nc = COLS[Math.min(COLS.length - 1, Math.max(0, ci + dc))];
    if (nr) { setSel({ id: nr.id, col: nc }); focusCell(gridRef, nr.id, nc); }
  };

  const startEdit = (r: Row, c: Col, initial?: string) => {
    if (DROPDOWN[c] || c === "C") return; // list cells open their list instead
    setSel({ id: r.id, col: c });
    setEditing({ id: r.id, col: c, draft: initial ?? cellValue(r, c) });
  };

  const onCellKey = (e: React.KeyboardEvent, r: Row, c: Col) => {
    if (editing) return;
    const k = e.key;
    if (k === "ArrowDown") { e.preventDefault(); move(1, 0); }
    else if (k === "ArrowUp") { e.preventDefault(); move(-1, 0); }
    else if (k === "ArrowRight" || (k === "Tab" && !e.shiftKey)) { e.preventDefault(); move(0, 1); }
    else if (k === "ArrowLeft" || (k === "Tab" && e.shiftKey)) { e.preventDefault(); move(0, -1); }
    else if (k === "Enter" || k === "F2") { e.preventDefault(); startEdit(r, c); }
    else if ((k === "Delete" || k === "Backspace") && !DROPDOWN[c] && c !== "C") { e.preventDefault(); update(r.id, cellPatch(c, "")); }
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); startEdit(r, c, k); }
  };

  const tableW = NUM_W + COLS.reduce((n, c) => n + SHEET_WIDTHS[c], 0);
  const padRows = Math.max(0, 3 - rows.length);

  return (
    <div className="gs-wrap" ref={gridRef}>
      <table className="gs" style={{ width: tableW, zoom: scale }}>
        <colgroup>
          <col style={{ width: NUM_W }} />
          {COLS.map((c) => <col key={c} style={{ width: SHEET_WIDTHS[c] }} />)}
        </colgroup>
        <thead>
          <tr className="gs-letters">
            <th className="gs-corner" />
            {COLS.map((c) => <th key={c} className={sel?.col === c ? "on" : ""}>{c}</th>)}
          </tr>
          <tr className="gs-r1" style={{ height: ROW_H.head }}>
            <th className="gs-num">1</th>
            {HEADER.map((h, i) => <td key={h} className={`c${COLS[i]}`}><div>{h}</div></td>)}
          </tr>
          <tr className="gs-r2" style={{ height: ROW_H.hint }}>
            <th className="gs-num">2</th>
            {HINTS.map((h, i) => <td key={i} className={`c${COLS[i]}`}><div>{h.split(String.fromCharCode(0x2060)).join("")}</div></td>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const iss = issues.get(r.id) || [];
            const rowSel = sel?.id === r.id;
            return (
              <tr key={r.id} className={`gs-data ${rowSel ? "row-on" : ""}`} style={{ height: ROW_H.data }}>
                <th className="gs-num">
                  <span>{i + 3}</span>
                  <button className="gs-del" onClick={() => removeRow(r.id)} title="Delete row" aria-label={`Delete row ${i + 3}`}>{String.fromCharCode(0xd7)}</button>
                  {r.preview && <span className="gs-peek"><img src={r.preview} alt="" /><em>{r.previewName}</em></span>}
                </th>
                {COLS.map((c) => {
                  const x = iss.find((q) => q.col === c && q.level === "error") || iss.find((q) => q.col === c);
                  const isSel = rowSel && sel?.col === c;
                  const isEdit = editing?.id === r.id && editing.col === c;
                  const list = DROPDOWN[c];
                  const v = cellValue(r, c);
                  return (
                    <td
                      key={c}
                      className={`c${c} ${isSel ? "sel" : ""} ${x ? `has-${x.level}` : ""}`}
                      title={x?.msg || (c === "C" && CAT_NAME[v] ? `${v} - ${CAT_NAME[v]}` : undefined)}
                    >
                      <div
                        className="gs-cell"
                        tabIndex={0}
                        data-cell={`${r.id}-${c}`}
                        onFocus={() => setSel({ id: r.id, col: c })}
                        onClick={() => startEdit(r, c)}
                        onDoubleClick={() => startEdit(r, c)}
                        onKeyDown={(e) => onCellKey(e, r, c)}
                      >
                        {list || c === "C" ? <span className={`gs-chip ${v ? "" : "empty"}`}>{v || "Select"}<i aria-hidden>{String.fromCharCode(0x25be)}</i></span> : v}
                      </div>
                      {(list || c === "C") && (
                        <select
                          className="gs-pick"
                          aria-label={`${HEADER[COLS.indexOf(c)]} row ${i + 3}`}
                          value={v}
                          onFocus={() => setSel({ id: r.id, col: c })}
                          onChange={(e) => update(r.id, cellPatch(c, e.target.value))}
                        >
                          <option value="">{c === "H" ? "(blank: no photos used)" : "-"}</option>
                          {c === "C"
                            ? CATEGORIES.map((o) => <option key={o.code} value={o.code}>{o.code} - {o.name}</option>)
                            : list!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      )}
                      {isEdit && (
                        <textarea
                          ref={editor}
                          className="gs-editor"
                          value={editing!.draft}
                          spellCheck={c === "B" || c === "D"}
                          onChange={(e) => setEditing({ ...editing!, draft: e.target.value })}
                          onBlur={commit}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") { e.preventDefault(); setEditing(null); focusCell(gridRef, r.id, c); }
                            else if (e.key === "Enter" && !e.altKey && !e.shiftKey) { e.preventDefault(); commit(); move(1, 0); }
                            else if (e.key === "Tab") { e.preventDefault(); commit(); move(0, e.shiftKey ? -1 : 1); }
                          }}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {!rows.length && (
            <tr className="gs-data gs-empty" style={{ height: ROW_H.data }}>
              <th className="gs-num">3</th>
              <td colSpan={8}>{empty}</td>
            </tr>
          )}
          {Array.from({ length: padRows }).map((_, i) => (
            <tr key={`p${i}`} className="gs-data gs-pad" style={{ height: ROW_H.data }}>
              <th className="gs-num">{rows.length + 3 + i + (rows.length ? 0 : 1)}</th>
              {COLS.map((c) => <td key={c} className={`c${c}`} />)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function focusCell(gridRef: React.RefObject<HTMLDivElement | null>, id: string, col: Col) {
  setTimeout(() => {
    const el = gridRef.current?.querySelector<HTMLElement>(`[data-cell="${id}-${col}"]`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, 20);
}

/** The "Instructions" tab, same cells, fills, merges and heights as the sheet. */
export function InstructionsTab() {
  const band = <tr style={{ height: 21 }}><td colSpan={2} className="gs-band" /></tr>;
  const sorted = [...CATEGORIES].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="gs-wrap">
      <table className="gs gs-plain" style={{ width: NUM_W + 734 }}>
        <colgroup><col style={{ width: NUM_W }} /><col style={{ width: 367 }} /><col style={{ width: 367 }} /></colgroup>
        <thead><tr className="gs-letters"><th className="gs-corner" /><th>A</th><th>B</th></tr></thead>
        <tbody className="gs-ins">
          {[
            <tr key="1" style={{ height: 106 }}><td colSpan={2} className="gs-gold b14"><div>INSTRUCTIONS</div></td></tr>,
            <tr key="2" style={{ height: 106 }}><td colSpan={2} className="gs-gold n14"><div>Fill out Columns A-H in the &quot;For Contributor&quot; tab using the following options below for specific columns. <br />When done, save the &quot;For Contributor&quot; tab as a .csv file to upload to the Adobe Stock Contributor Portal.</div></td></tr>,
            <tr key="3" style={{ height: 21 }}><td colSpan={2} className="gs-band" /></tr>,
            <tr key="4" style={{ height: 66 }}><td colSpan={2} className="gs-cream b12"><div>Templates Categories<br />Use the following numbers to correspond to the correct Templates Category <br />(Column C in &quot;For Contributors&quot;)</div></td></tr>,
            ...sorted.map((c, i) => (
              <tr key={c.code} style={{ height: 22 }}>
                <td className="gs-cat"><div>{c.name}</div></td>
                <td className={`gs-code ${i === 0 ? "top" : ""}`}><div>{c.code}</div></td>
              </tr>
            )),
            <tr key="32" style={{ height: 21 }}><td colSpan={2} className="gs-band" /></tr>,
            <tr key="33" style={{ height: 66 }}><td colSpan={2} className="gs-cream n12"><div>Colorspace<br />Use the dropdown options to fill out<br />(Column F in &quot;For Contributors&quot;) </div></td></tr>,
            <tr key="34" style={{ height: 21 }}><td colSpan={2} className="gs-band" /></tr>,
            <tr key="35" style={{ height: 66 }}><td colSpan={2} className="gs-cream n12"><div>Disclaimers<br />Use the dropdown options to fill out - if no photos used, leave blank<br />(Column H in &quot;For Contributors&quot;)</div></td></tr>,
            band,
          ].map((tr, i) => {
            const el = tr as React.ReactElement<{ children: React.ReactNode; style: React.CSSProperties }>;
            return <tr key={i} style={el.props.style}><th className="gs-num">{i + 1}</th>{el.props.children}</tr>;
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The "Lists" tab. */
export function ListsTab() {
  const rows: [string, boolean][] = [["Colorspace", true], ["CMYK", false], ["RGB", false], ["", false], ["Disclaimers", true], [DISCLAIMERS[1], false], [DISCLAIMERS[0], false], ["", false]];
  return (
    <div className="gs-wrap">
      <table className="gs gs-plain" style={{ width: NUM_W + 457 }}>
        <colgroup><col style={{ width: NUM_W }} /><col style={{ width: 457 }} /></colgroup>
        <thead><tr className="gs-letters"><th className="gs-corner" /><th>A</th></tr></thead>
        <tbody>
          {rows.map(([t, b], i) => (
            <tr key={i} style={{ height: 21 }}><th className="gs-num">{i + 1}</th><td className={`gs-list ${b ? "b" : ""}`}><div>{t}</div></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
