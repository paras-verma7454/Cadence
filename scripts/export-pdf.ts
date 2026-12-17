/**
 * Exports docs/TECHNICAL.md to docs/TECHNICAL.pdf with a clean editorial look.
 *
 *   npm run docs:pdf
 *
 * Understands the Markdown subset the technical note uses (headings,
 * paragraphs, bullets, numbered items, bold, inline code, images). Two blocks
 * get special treatment so the PDF is not just text:
 *
 *  - ```mermaid blocks are drawn as a vector architecture diagram (the source
 *    still renders on GitHub, where Mermaid is supported).
 *  - ![caption](path) becomes an embedded figure with a caption.
 *
 * Standard PDF fonts can't encode arrows, so those are transliterated.
 */
import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const INK = "#1a1714";
const MUTED = "#6b645c";
const HAIRLINE = "#e7e2da";
const PAPER = "#ffffff";

const root = path.join(import.meta.dirname, "..");
const source = path.join(root, "docs", "TECHNICAL.md");
const target = path.join(root, "docs", "TECHNICAL.pdf");

const SUBSTITUTIONS: [RegExp, string][] = [
  [/\u2192/g, "->"],
  [/\u2190/g, "<-"],
  [/\u2500/g, "-"],
  [/\u2502/g, "|"],
  [/\u251c/g, "+"],
  [/\u2514/g, "+"],
  [/\u250c/g, "+"],
  [/\u2510/g, "+"],
  [/\u2518/g, "+"],
  [/\u25bc/g, "v"],
  [/\u25b2/g, "^"],
];

function sanitize(text: string): string {
  return SUBSTITUTIONS.reduce((acc, [re, rep]) => acc.replace(re, rep), text);
}

type Block =
  | { type: "h1" | "h2" | "h3" | "p" | "li" | "oli"; text: string }
  | { type: "code"; text: string }
  | { type: "mermaid"; text: string }
  | { type: "figure"; text: string; src: string };

function parse(markdown: string): Block[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: "p", text: paragraph.join(" ") });
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("```")) {
      flush();
      const language = line.slice(3).trim().toLowerCase();
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        code.push(lines[i]);
        i++;
      }
      blocks.push({
        type: language === "mermaid" ? "mermaid" : "code",
        text: code.join("\n"),
      });
      continue;
    }

    const image = /^!\[(.*?)\]\((.*?)\)\s*$/.exec(line);
    if (image) {
      flush();
      blocks.push({ type: "figure", text: image[1], src: image[2] });
      continue;
    }

    if (/^###\s/.test(line)) {
      flush();
      blocks.push({ type: "h3", text: line.replace(/^###\s+/, "") });
    } else if (/^##\s/.test(line)) {
      flush();
      blocks.push({ type: "h2", text: line.replace(/^##\s+/, "") });
    } else if (/^#\s/.test(line)) {
      flush();
      blocks.push({ type: "h1", text: line.replace(/^#\s+/, "") });
    } else if (/^-\s+/.test(line)) {
      flush();
      blocks.push({ type: "li", text: line.replace(/^-\s+/, "") });
    } else if (/^\d+\.\s+/.test(line)) {
      flush();
      blocks.push({ type: "oli", text: line });
    } else if (line.trim() === "") {
      flush();
    } else {
      paragraph.push(line.trim());
    }
  }
  flush();
  return blocks;
}

const doc = new PDFDocument({
  size: "A4",
  margins: { top: 42, bottom: 38, left: 50, right: 50 },
  bufferPages: true,
  info: {
    Title: "Cadence - Technical Notes",
    Author: "Cadence",
    Subject: "Crystal Group hiring assignment - technical document",
  },
});
doc.pipe(fs.createWriteStream(target));

const BODY = 8.9;
const GAP = 1.7;

function inline(
  text: string,
  layout: { x?: number; width?: number } = {},
): void {
  const contentWidth =
    doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const x = layout.x ?? doc.page.margins.left;
  const width =
    layout.width ?? contentWidth - (x - doc.page.margins.left);

  const tokens = sanitize(text)
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .filter((token) => token.length > 0);

  tokens.forEach((token, index) => {
    const last = index === tokens.length - 1;
    const options = { continued: !last, lineGap: GAP, x, width };
    if (token.startsWith("**") && token.endsWith("**")) {
      doc.font("Times-Bold").fontSize(BODY + 0.4).fillColor(INK);
      doc.text(token.slice(2, -2), options);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      doc.font("Courier").fontSize(BODY - 0.6).fillColor(INK);
      doc.text(token.slice(1, -1), options);
    } else {
      doc.font("Helvetica").fontSize(BODY).fillColor(INK);
      doc.text(token, options);
    }
  });
}

/**
 * Draws the architecture as boxes and arrows. Deliberately hand-laid out for
 * this one diagram rather than a general Mermaid renderer: the goal is a
 * readable figure on the page, not a diagramming engine.
 */
function drawArchitectureDiagram(): void {
  const left = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const center = left + width / 2;

  const box = (x: number, y: number, w: number, h: number) => {
    doc
      .roundedRect(x, y, w, h, 2.5)
      .lineWidth(0.7)
      .strokeColor(HAIRLINE)
      .fillColor(PAPER)
      .fillAndStroke();
  };

  const label = (
    value: string,
    x: number,
    y: number,
    w: number,
    size: number,
    color = INK,
    font = "Helvetica",
  ) => {
    doc
      .font(font)
      .fontSize(size)
      .fillColor(color)
      .text(value, x, y, { width: w, align: "center", lineGap: 0.6 });
  };

  const down = (x: number, y1: number, y2: number) => {
    doc.moveTo(x, y1).lineTo(x, y2).lineWidth(0.7).strokeColor(MUTED).stroke();
    doc
      .moveTo(x - 2.6, y2 - 4.5)
      .lineTo(x, y2)
      .lineTo(x + 2.6, y2 - 4.5)
      .lineWidth(0.7)
      .strokeColor(MUTED)
      .stroke();
  };

  let y = doc.y + 1;

  // Browser
  const browserW = 104;
  box(center - browserW / 2, y, browserW, 17);
  label("Browser", center - browserW / 2, y + 4.5, browserW, 7.4);
  y += 17;
  down(center, y, y + 10);
  y += 10;

  // Next.js container with its four server entry points
  const containerH = 52;
  box(left, y, width, containerH);
  label(
    "NEXT.JS ON VERCEL · APP ROUTER",
    left + 8,
    y + 5,
    width - 16,
    6.2,
    MUTED,
  );

  const columns: [string, string][] = [
    ["Server Components", "read Postgres"],
    ["Server action", "review upsert"],
    ["/api/ai/*", "Gemini -> Groq"],
    ["/api/session", "signed cookie"],
  ];
  const gap = 5;
  const inner = width - 16;
  const colW = (inner - gap * 3) / 4;
  columns.forEach(([title, subtitle], index) => {
    const x = left + 8 + index * (colW + gap);
    box(x, y + 15, colW, 30);
    label(title, x + 2, y + 20, colW - 4, 6.5, INK, "Helvetica-Bold");
    label(subtitle, x + 2, y + 30, colW - 4, 6, MUTED);
  });
  y += containerH;

  // Data stores
  const storeW = width * 0.42;
  const leftX = left + width * 0.06;
  const rightX = left + width * 0.52;
  down(leftX + storeW / 2, y, y + 10);
  down(rightX + storeW / 2, y, y + 10);
  y += 10;

  box(leftX, y, storeW, 24);
  label("Neon Postgres", leftX, y + 4, storeW, 6.9, INK, "Helvetica-Bold");
  label("users · reviews · insights", leftX, y + 13, storeW, 6, MUTED);

  box(rightX, y, storeW, 24);
  label("Gemini / Groq", rightX, y + 4, storeW, 6.9, INK, "Helvetica-Bold");
  label("free tier · validated output", rightX, y + 13, storeW, 6, MUTED);

  doc.y = y + 24;
}

/** Embeds an image centred on the page with a caption underneath. */
function drawFigure(caption: string, src: string): void {
  const abs = path.isAbsolute(src) ? src : path.join(root, "docs", src);
  if (!fs.existsSync(abs)) {
    console.warn(`Missing figure: ${abs}`);
    return;
  }

  // PDFKit's runtime `openImage` returns the decoded image (with pixel
  // dimensions) but isn't part of the published type definitions.
  const image = (
    doc as unknown as {
      openImage(src: string): { width: number; height: number };
    }
  ).openImage(abs);
  const contentWidth =
    doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const maxW = Math.min(contentWidth, 276);
  const maxH = 190;
  const scale = Math.min(maxW / image.width, maxH / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  const x = doc.page.margins.left + (contentWidth - w) / 2;

  if (doc.y + h + 14 > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
  }

  const y = doc.y;
  doc.image(abs, x, y, { width: w, height: h });
  doc
    .font("Times-Italic")
    .fontSize(7)
    .fillColor(MUTED)
    .text(sanitize(caption), doc.page.margins.left, y + h + 3, {
      width: contentWidth,
      align: "center",
      lineGap: 0.5,
    });
  doc.y = y + h + 18;
}

const blocks = parse(fs.readFileSync(source, "utf8"));

blocks.forEach((block) => {
  switch (block.type) {
    case "h1":
      doc.font("Times-Bold").fontSize(18).fillColor(INK).text(sanitize(block.text));
      doc.moveDown(0.12);
      doc
        .moveTo(doc.page.margins.left, doc.y)
        .lineTo(doc.page.width - doc.page.margins.right, doc.y)
        .lineWidth(0.7)
        .strokeColor(HAIRLINE)
        .stroke();
      doc.moveDown(0.4);
      break;
    case "h2":
      doc.font("Helvetica").fontSize(BODY);
      doc.moveDown(0.65);
      doc
        .font("Times-Bold")
        .fontSize(11.2)
        .fillColor(INK)
        .text(sanitize(block.text), { lineGap: 1 });
      doc.moveDown(0.15);
      break;
    case "h3":
      doc.moveDown(0.3);
      doc
        .font("Times-Bold")
        .fontSize(9.8)
        .fillColor(MUTED)
        .text(sanitize(block.text));
      doc.moveDown(0.1);
      break;
    case "p":
      inline(block.text);
      doc.moveDown(0.3);
      break;
    case "li":
      inline(`•  ${block.text}`);
      doc.moveDown(0.16);
      break;
    case "oli": {
      // Hanging indent: the number sits in the margin, wrapped lines align
      // with the text rather than the number.
      const match = /^(\d+\.)\s+([\s\S]*)$/.exec(block.text);
      if (!match) {
        inline(block.text);
        break;
      }
      const contentWidth =
        doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const y = doc.y;
      doc
        .font("Helvetica")
        .fontSize(BODY)
        .fillColor(INK)
        .text(match[1], doc.page.margins.left, y, { lineBreak: false });
      doc.y = y;
      inline(match[2], { x: doc.page.margins.left + 16, width: contentWidth - 16 });
      break;
    }
    case "mermaid":
      doc.moveDown(0.15);
      drawArchitectureDiagram();
      doc.moveDown(0.35);
      break;
    case "figure":
      doc.font("Helvetica").fontSize(BODY);
      doc.moveDown(0.1);
      drawFigure(block.text, block.src);
      doc.font("Helvetica").fontSize(BODY);
      doc.moveDown(0.25);
      break;
    case "code":
      doc.moveDown(0.2);
      doc.font("Courier").fontSize(7.2).fillColor(INK);
      doc.text(sanitize(block.text), { lineGap: 1.2, indent: 8 });
      doc.moveDown(0.4);
      break;
  }
});

// Footer on every page (buffered so we know how many there are).
const range = doc.bufferedPageRange();
for (let index = range.start; index < range.start + range.count; index++) {
  doc.switchToPage(index);
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor(MUTED)
    .text(
      "Cadence - Technical Notes - Crystal Group",
      doc.page.margins.left,
      doc.page.height - 26,
      { lineBreak: false },
    );
}

doc.end();
console.log(`Wrote ${path.relative(root, target)} (${range.count} page${range.count === 1 ? "" : "s"})`);
