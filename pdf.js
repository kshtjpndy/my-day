"use strict";
/* The slides as a PDF: each page is a sharp picture with its words behind it, so that they can be searched and copied.
   Written by hand, on this device. A PDF can't be edited like the PowerPoint file, and the app says so. */
const PDF_WIDE = 1920;
/* Words in the letters every PDF reader knows; others can't stand behind the picture, only in it. */
const pdfWords = (text) => String(text).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, "-").replace(/…/g, "...").replace(/→/g, "to").replace(/[^\x20-\xff]/g, "");
const pdfSafe = (text) => pdfWords(text).replace(/[\\()]/g, (sign) => `\\${sign}`);
async function pdfPages(d, short, withNotes) {
  const look = lookOf(d), list = slidesOf(d, short), full = !d.plain, photos = {}; await lettersReady(look);
  for (const id of [look.theme?.logo, ...list.map((slide) => slide.photo)]) if (id && !photos[id]) photos[id] = await fetch(photoUrl(id)).then((x) => x.blob()).then(createImageBitmap).catch(() => null);
  const pages = [];
  for (const [i, slide] of list.entries()) {
    const canvas = document.createElement("canvas"); canvas.width = withNotes ? 1240 : PDF_WIDE; canvas.height = withNotes ? 1754 : (PDF_WIDE * 9) / 16;
    const pen = canvas.getContext("2d"); pen.fillStyle = "#ffffff"; pen.fillRect(0, 0, canvas.width, canvas.height);
    const { head, shapes } = slideShapes(slide, look, full), said = [head.text, ...shapes.filter((o) => o.type === "text").map((o) => o.text)];
    if (!withNotes) { paintSlide(pen, slide, look, 0, 0, PDF_WIDE / WIDE, full, photos); if (i && !shapes.some((o) => o.type === "table" && o.y > 6.5)) { pen.fillStyle = "#777777"; pen.font = "22px Arial"; pen.textAlign = "right"; pen.fillText(String(i + 1), canvas.width - 90, canvas.height - 48); } }
    else {
      paintSlide(pen, slide, look, 90, 100, 1060 / WIDE, full, photos); pen.strokeStyle = "#cccccc"; pen.lineWidth = 2; pen.strokeRect(90, 100, 1060, (1060 * 9) / 16);
      let size = 30, rows; const words = slide.notes || ""; do { size -= 1; pen.font = `${size}px Arial`; rows = words.split("\n").flatMap((part) => { const out = [""]; for (const word of part.split(" ")) { const next = `${out.at(-1)} ${word}`.trim(); if (pen.measureText(next).width > 1060) out.push(word); else out[out.length - 1] = next; } return out; }); } while (size > 14 && rows.length * size * 1.45 > 860);
      pen.fillStyle = "#222222"; pen.textAlign = "left"; rows.forEach((row, n) => pen.fillText(row, 90, 780 + n * size * 1.45)); pen.fillStyle = "#777777"; pen.font = "22px Arial"; pen.fillText(d.title, 90, 1700, 900); pen.textAlign = "right"; pen.fillText(String(i + 1), 1150, 1700); if (words) said.push(...rows);
    }
    const blob = await new Promise((done, fail) => canvas.toBlob((x) => (x ? done(x) : fail(new Error("no picture"))), "image/jpeg", 0.9)); pages.push({ w: canvas.width, h: canvas.height, jpeg: new Uint8Array(await blob.arrayBuffer()), said });
  }
  return pages;
}
function pdfFile(pages, title) {
  const parts = [], places = []; let at = 0; const bytes = (text) => Uint8Array.from(text, (x) => x.charCodeAt(0) & 255), add = (part) => { const one = typeof part === "string" ? bytes(part) : part; parts.push(one); at += one.length; };
  const object = (n, head, stream) => { places[n] = at; add(`${n} 0 obj\n${head}\n`); if (stream) { add("stream\n"); add(stream); add("\nendstream\n"); } add("endobj\n"); };
  const name = `<FEFF${[...String(title)].flatMap((x) => x.length > 1 ? [x.charCodeAt(0), x.charCodeAt(1)] : [x.charCodeAt(0)]).map((x) => x.toString(16).padStart(4, "0")).join("")}>`;
  add("%PDF-1.5\n%\xe2\xe3\xcf\xd3\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>"); object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 3} 0 R`).join(" ")}] >>`);
  object(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"); object(4, `<< /Title ${name} >>`);
  pages.forEach((page, i) => {
    const n = 5 + i * 3, wide = page.w > page.h ? 960 : 595, high = Math.round((wide * page.h) / page.w), words = page.said.map(pdfSafe).filter((x) => x.trim());
    const draw = bytes(`BT /F1 10 Tf 3 Tr 24 ${high - 24} Td 12 TL\n${words.map((x) => `(${x}) Tj T*`).join("\n")}\nET\nq ${wide} 0 0 ${high} 0 0 cm /Slide Do Q`);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wide} ${high}] /Resources << /Font << /F1 3 0 R >> /XObject << /Slide ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${draw.length} >>`, draw); object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${page.w} /Height ${page.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>`, page.jpeg);
  });
  const total = 5 + pages.length * 3, start = at; add(`xref\n0 ${total}\n0000000000 65535 f \n${places.slice(1).map((x) => `${String(x).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${total} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
const deckPdf = async (d, short = false, withNotes = false) => pdfFile(await pdfPages(d, short, withNotes), d.title);
function pdfSide(d) {
  const box = el("section", "leaving"), state = el("p", "soft"); state.setAttribute("role", "status");
  const make = (name, withNotes) => { const button = press(name, async () => { const all = box.querySelectorAll("button"); all.forEach((x) => { x.disabled = true; }); state.textContent = t("Making the file"); try { await saveFile(fileName(d).replace(/\.pptx$/, `${withNotes ? " notes" : ""}.pdf`), await deckPdf(goingOut(d), stage.short, withNotes)); state.textContent = ""; } catch { state.textContent = t("The file couldn't be made. Reload the page and try again."); } all.forEach((x) => { x.disabled = false; }); }); return button; };
  const slides = make(t("PDF of the slides"), false), notes = make(t("PDF with my notes"), true); slides.id = "pdf-save"; notes.id = "pdf-notes";
  box.append(el("h3", "", t("To send or print")), el("p", "", t("A PDF looks the same on every device. It can't be changed and has no links or animations; for that, take the PowerPoint file.")), line(slides, notes), state); return box;
}
