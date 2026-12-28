import { InvalidInput } from "../profiles/input.ts";
import { MAX_FILE_BYTES, TOO_BIG } from "./limits.ts";

/*
 * Do arquivo ao texto, neste computador e sem LLM. O tipo sai dos primeiros
 * bytes: extensão e MIME são o que o navegador disse, e podem mentir.
 */

const MAX_CHARS = 40_000;
/** Menos que isto é página digitalizada, capa ou engano. */
const MIN_CHARS = 120;

const startsWith = (bytes: Uint8Array, signature: readonly number[]) => signature.every((byte, i) => bytes[i] === byte);
const PDF = [0x25, 0x50, 0x44, 0x46];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLD_WORD = [0xd0, 0xcf, 0x11, 0xe0];

const refuse = (message: string) => new InvalidInput({ file: message });

export async function readResumeFile(bytes: Uint8Array): Promise<string> {
  if (bytes.length === 0) throw refuse("O arquivo está vazio.");
  if (bytes.length > MAX_FILE_BYTES) throw refuse(TOO_BIG);
  if (startsWith(bytes, PDF)) {
    const text = tidy(await readPdf(bytes));
    if (text.length < MIN_CHARS) throw refuse("Este PDF é uma imagem: não há texto para ler. Exporte de novo ou cole o texto.");
    return withinLimit(text, "file");
  }
  if (startsWith(bytes, ZIP)) return enough(tidy(await readDocx(bytes)), "file");
  if (startsWith(bytes, OLD_WORD)) throw refuse("O formato .doc antigo não abre aqui. Salve como PDF ou DOCX.");
  return enough(tidy(readPlain(bytes)), "file");
}

export const readPastedResume = (text: string): string => enough(tidy(text), "text");

function enough(text: string, field: "file" | "text"): string {
  if (text.length < MIN_CHARS) throw new InvalidInput({ [field]: "Há pouco texto aqui. Envie o currículo inteiro." });
  return withinLimit(text, field);
}

function withinLimit(text: string, field: "file" | "text"): string {
  if (text.length <= MAX_CHARS) return text;
  const size = text.length.toLocaleString("pt-BR");
  throw new InvalidInput({ [field]: `O currículo tem ${size} caracteres e o limite é 40.000. Tire o que não interessa e envie de novo.` });
}

async function readPdf(bytes: Uint8Array): Promise<string> {
  const { extractText } = await import("unpdf");
  try {
    // O pdf.js fica com o buffer que recebe, então ele leva uma cópia.
    const { text } = await extractText({ data: bytes.slice(), verbosity: 0 }, { mergePages: false });
    return text.join("\n\n");
  } catch (error) {
    const locked = error instanceof Error && error.name === "PasswordException";
    throw refuse(locked ? "Este PDF pede senha. Salve uma cópia sem senha." : "Este PDF não abre. Exporte de novo ou cole o texto.");
  }
}

async function readDocx(bytes: Uint8Array): Promise<string> {
  const { default: mammoth } = await import("mammoth");
  try {
    return (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
  } catch {
    throw refuse("Este arquivo não é um DOCX que dê para ler. Salve como PDF ou cole o texto.");
  }
}

function readPlain(bytes: Uint8Array): string {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!text.includes("\0")) return text;
  } catch {
    // Não é UTF-8: imagem, planilha ou outro formato.
  }
  throw refuse("Use um arquivo PDF, DOCX ou TXT.");
}

/** Tira o que é da página, e não do currículo: numeração, hífen invisível, linha em branco sobrando. */
export function tidy(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/^ ?(?:page|página) \d+ (?:of|de) \d+ ?$/gim, "")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
