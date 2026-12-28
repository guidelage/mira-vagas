import PDFDocument from "pdfkit";
import type { Header } from "./header.ts";
import type { Language } from "./language.ts";
import type { Line } from "./lines.ts";

/*
 * Currículo em PDF que um programa de triagem lê: uma coluna, texto de verdade,
 * fonte comum, sem tabela, imagem nem ícone. A ordem do texto é a da leitura.
 */

const MARGIN = 54;
/** Papel impresso não tem tema: preto e cinza com nome, fora dos tokens da tela. */
const INK = "black";
const SOFT = "dimgray";

/** As fontes padrão do PDF só têm as letras da Europa ocidental. O que não existe nelas viraria lixo. */
const SWAPS: Record<string, string> = { "→": "->", "←": "<-", "≥": ">=", "≤": "<=", "≈": "~", "−": "-", "‑": "-", "\u00a0": " ", "\u202f": " ", "✓": "", "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "●": "•", "▪": "•" };
const WINDOWS_1252 = /[^\u0020-\u007e\u00a1-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/gu;
export function printable(text: string): string {
  const swapped = text.normalize("NFC").replace(/./gu, (letter) => SWAPS[letter] ?? letter);
  // "ł" e "ğ" perdem o sinal, mas continuam legíveis. O que nem assim cabe sai.
  return swapped.replace(WINDOWS_1252, (letter) => letter.normalize("NFD").replace(/\p{M}/gu, "").replace(WINDOWS_1252, "")).replace(/ {2,}/g, " ");
}

export function resumePdf({ header, lines, language, title }: { header: Header; lines: readonly Line[]; language: Language; title: string }): Promise<Buffer> {
  const pdf = new PDFDocument({
    size: language === "en" ? "LETTER" : "A4", margin: MARGIN, lang: language === "en" ? "en-US" : "pt-BR", tagged: true, displayTitle: true, pdfVersion: "1.7",
    info: { Title: printable(title), Author: printable(header.name) },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });

  const root = pdf.struct("Document");
  pdf.addStructure(root);
  const width = pdf.page.width - MARGIN * 2;
  const bottom = pdf.page.height - MARGIN;
  /** Título no pé da página, longe do que ele apresenta, confunde quem lê. */
  const keep = (space: number) => {
    if (pdf.y + space > bottom) pdf.addPage();
  };
  const write = (tag: string, text: string, { size = 10.5, bold = false, color = INK, before = 0, indent = 0, gap = 1.5 } = {}) => {
    const content = printable(text);
    if (!content.trim()) return;
    if (before > 0 && pdf.y > MARGIN) pdf.y += before;
    root.add(
      pdf.struct(tag, {}, () => {
        pdf.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(color).text(content, MARGIN + indent, pdf.y, { width: width - indent, lineGap: gap });
      }),
    );
  };

  write("H1", header.name, { size: 19, bold: true });
  for (const line of lines.filter(({ kind }) => kind === "title")) write("P", line.text, { size: 12, before: 2 });
  write("P", header.contact, { size: 9.5, color: SOFT, before: 3 });
  for (const { kind, text } of lines) {
    if (kind === "section") {
      keep(60);
      write("H2", text, { size: 12, bold: true, before: 13 });
      const y = pdf.y + 1;
      pdf.markContent("Artifact", { type: "Layout" });
      pdf.moveTo(MARGIN, y).lineTo(MARGIN + width, y).lineWidth(0.5).strokeColor("darkgray").stroke();
      pdf.endMarkedContent();
      pdf.y = y + 5;
    } else if (kind === "role") {
      keep(36);
      write("H3", text, { bold: true, before: 5 });
    } else if (kind === "item") write("P", `• ${text}`, { indent: 8, before: 1 });
    else if (kind === "text") write("P", text, { before: 2 });
  }
  root.end();
  pdf.end();
  return done;
}

/** "curriculo-ana-prado-cobalto-saude.pdf" */
export function fileName(language: Language, ...parts: (string | null)[]): string {
  const slug = parts.map((part) => (part ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)).filter(Boolean);
  return `${[language === "en" ? "resume" : "curriculo", ...slug].join("-")}.pdf`;
}
