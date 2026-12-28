import { EMAIL, PHONES } from "../resume/extract.ts";

/** O que abre o currículo e o dossiê. Fica neste computador: a IA nunca recebe. */
export interface Header {
  name: string;
  contact: string;
}

const LINK = /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in|github\.com|gitlab\.com|behance\.net)\/[\w%.-]+/gi;
const NOT_NAME = /curr[ií]culo|curriculum|resume|vitae|perfil|profissional|contato|objetivo|experi[eê]ncia/i;

/** Nome e contato que estão no currículo base. O que não achar fica vazio, para a pessoa escrever. */
export function inferHeader(resume: string | null, location: string | null): Header {
  if (!resume) return { name: "", contact: "" };
  const top = resume.split("\n").map((line) => line.replace(/^[#*\s]+|[*\s]+$/g, "")).filter(Boolean).slice(0, 6);
  const name = top.find((line) => line.length <= 60 && !NOT_NAME.test(line) && /^\p{Lu}[\p{L}'’.-]+(?:\s+[\p{L}'’.-]+){1,6}$/u.test(line)) ?? "";
  const first = (pattern: RegExp) => resume.match(pattern)?.[0];
  const phone = PHONES.map(first).find(Boolean);
  const links = [...new Set(resume.match(LINK) ?? [])].slice(0, 2).map((link) => link.replace(/^https?:\/\/(www\.)?/, ""));
  return { name, contact: [location, phone, first(EMAIL), ...links].filter(Boolean).join(" | ") };
}
