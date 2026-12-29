"use strict";
/* Figures for a presentation from the person's own Excel or CSV file. The file is read here in the page; only its text goes on. */
const SHEET_LIMIT = 7000;
/* Cell values as people see them: percentages and dates are only numbers inside the file. */
function cellReader(styles) {
  const all = (tag) => [...(styles?.getElementsByTagName(tag) || [])], own = Object.fromEntries(all("numFmt").map((x) => [x.getAttribute("numFmtId"), x.getAttribute("formatCode") || ""]));
  const kinds = [...(all("cellXfs")[0]?.children || [])].map((x) => { const id = x.getAttribute("numFmtId"), code = (own[id] || "").replace(/"[^"]*"|\[[^\]]*\]/g, ""); return ["9", "10"].includes(id) || code.includes("%") ? "%" : (Number(id) >= 14 && Number(id) <= 17) || id === "22" || /[dy]/i.test(code) ? "day" : ""; });
  const tidy = (n) => String(Math.round(n * 1e4) / 1e4);
  return (cell, shared) => {
    const type = cell.getAttribute("t"), raw = cell.getElementsByTagName("v")[0]?.textContent ?? "", kind = kinds[Number(cell.getAttribute("s") || 0)];
    if (type === "s") return shared[Number(raw)] ?? ""; if (type === "inlineStr") return [...cell.getElementsByTagName("t")].map((x) => x.textContent).join(""); if (type === "e") return "";
    if (raw === "" || type === "str" || type === "b" || !Number.isFinite(Number(raw))) return raw;
    if (kind === "%") return `${tidy(Number(raw) * 100)}%`;
    if (kind === "day" && Number(raw) > 366 && Number(raw) < 80000) return new Date(Math.round((Number(raw) - 25569) * 864e5)).toISOString().slice(0, 10);
    return tidy(Number(raw));
  };
}
async function readSheet(file) {
  const parts = await unzip(file, /^xl\/(sharedStrings|styles|workbook|worksheets\/sheet\d+)\.xml$/), xml = (name) => (parts[name] ? new DOMParser().parseFromString(parts[name], "application/xml") : null);
  const shared = [...(xml("xl/sharedStrings.xml")?.getElementsByTagName("si") || [])].map((x) => [...x.getElementsByTagName("t")].map((y) => y.textContent).join("")), show = cellReader(xml("xl/styles.xml"));
  const names = [...(xml("xl/workbook.xml")?.getElementsByTagName("sheet") || [])].map((x) => x.getAttribute("name")), sheets = Object.keys(parts).filter((name) => name.includes("/sheet")).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  const text = sheets.map((name, i) => {
    const rows = [...xml(name).getElementsByTagName("row")].slice(0, 400).map((row) => { const line = []; for (const cell of row.getElementsByTagName("c")) { const letters = (cell.getAttribute("r") || "").match(/^[A-Z]+/)?.[0], at = letters ? [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : line.length; if (at < 40) line[at] = show(cell, shared).replace(/\s+/g, " ").trim(); } return Array.from(line, (x) => x ?? "").join(" | ").replace(/( \| )+$/, ""); }).filter((line) => line.replace(/[| ]/g, ""));
    return rows.length ? `${names.length === sheets.length ? names[i] : `Sheet ${i + 1}`}:\n${rows.join("\n")}` : "";
  }).filter(Boolean).join("\n\n");
  return { text, cut: false };
}
/* Any file that may stand behind a presentation, as text. */
async function readFigures(file) {
  if (file.size > FILE_LIMIT) throw { say: t("That file is too big. The limit is 8 MB.") };
  const is = (end) => new RegExp(`\\.(${end})$`, "i").test(file.name), raw = is("xlsx|xlsm") ? await readSheet(file) : is("pdf") ? await readPdf(file) : is("docx") ? await readWord(file) : is("csv|tsv|txt|md") ? { text: await file.text() } : null;
  if (!raw) throw { say: t("I can read Excel (.xlsx), CSV, Word (.docx), PDF and text files.") };
  const text = withoutContact(raw.text).replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw { say: t("I found no text or figures in that file.") };
  return { name: file.name.slice(0, 80), text: text.slice(0, SHEET_LIMIT), cut: Boolean(raw.cut) || text.length > SHEET_LIMIT };
}
