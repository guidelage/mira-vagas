import { createHash } from "node:crypto";
import type { Header } from "../materials/header.ts";
import type { Language } from "../materials/language.ts";
import type { Line } from "../materials/lines.ts";
import { PALETTE, STYLE } from "./style.ts";

/*
 * A página que a pessoa manda por link. Um arquivo só, sem fonte, imagem nem código
 * de fora. O HTML é montado aqui: o texto da IA e da pessoa entra sempre escapado.
 */

export interface DossierPage {
  title: string;
  recipient: string | null;
  header: Header;
  lines: readonly Line[];
  language: Language;
}

const WORDS = {
  pt: { lang: "pt-BR", for: "Para", talk: "Vamos conversar", gone: "Esta página saiu do ar", goneText: "Quem mandou este link tirou a página do ar." },
  en: { lang: "en", for: "For", talk: "Let's talk", gone: "This page is offline", goneText: "The person who sent this link has taken it down." },
} as const;

const escape = (text: string) => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/**
 * Conta a abertura e os cliques. Sem cookie nem nada guardado no aparelho: o código
 * da sessão é sorteado a cada abertura e some quando a página fecha. "?eu" é a
 * própria pessoa conferindo, e não conta.
 */
const SCRIPT = `(()=>{const u=document.documentElement.dataset.evento;if(!u||location.search==="?eu")return;
const s=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,"0")).join("");
const send=(k,t="")=>{try{navigator.sendBeacon(u,JSON.stringify({s,k,t}))}catch{}};
let seen=false;const open=()=>{if(!seen&&document.visibilityState==="visible"){seen=true;send("open")}};
open();document.addEventListener("visibilitychange",open);
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("a[data-alvo]");if(a)send("click",a.dataset.alvo)})})()`;
const SCRIPT_HASH = `'sha256-${createHash("sha256").update(SCRIPT).digest("base64")}'`;

/** Só o próprio estilo, o próprio código e o aviso de visita. */
export const POLICY = `default-src 'none'; style-src 'unsafe-inline'; script-src ${SCRIPT_HASH}; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
/** No endereço do painel a página ainda perde a origem: ela não alcança cookie, dado nem ação do MiraVagas. */
export const SANDBOX = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation";

export const HEADERS = {
  "x-content-type-options": "nosniff",
  // "no-referrer" faria o navegador mandar a contagem sem dizer de que página ela vem, e ela seria recusada.
  "referrer-policy": "same-origin",
  "x-robots-tag": "noindex, nofollow",
} as const;

/** `visits` é para onde o aviso de abertura vai. Sem ele a página não conta nada. */
export function dossierHtml({ title, recipient, header, lines, language }: DossierPage, visits: string | null): string {
  const words = WORDS[language];
  const contacts = parseContact(header.contact);
  const links = contacts.filter(({ href }) => href !== null);
  const loose = contacts.filter(({ href }) => href === null).map(({ text }) => text);
  const body = `<header>
<p class="quem">${[header.name, ...loose].filter(Boolean).map(escape).join(" · ")}</p>
<h1>${escape(title)}</h1>
${recipient ? `<p class="para">${words.for} ${escape(recipient)}</p>` : ""}
</header>
<main>${chapters(lines)}</main>
<footer>
<h2>${words.talk}</h2>
${header.name ? `<p>${escape(header.name)}</p>` : ""}
<ul>${links.map(({ text, href, target }) => `<li><a href="${escape(href ?? "")}" data-alvo="${escape(target)}" target="_blank" rel="noopener noreferrer">${escape(text)}</a></li>`).join("")}</ul>
</footer>`;
  return document({ lang: words.lang, title: `${title}${header.name ? `, ${header.name}` : ""}`, body, visits });
}

/** O que fica no lugar quando a Cloudflare não deixa apagar a última versão. */
export const goneHtml = (language: Language): string =>
  document({ lang: WORDS[language].lang, title: WORDS[language].gone, body: `<header><h1>${WORDS[language].gone}</h1><p class="para">${WORDS[language].goneText}</p></header>`, visits: null });

function document({ lang, title, body, visits }: { lang: string; title: string; body: string; visits: string | null }): string {
  return `<!doctype html>
<html lang="${lang}"${visits ? ` data-evento="${escape(visits)}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<title>${escape(title)}</title>
<style>${PALETTE}${STYLE}</style>
</head>
<body>
${body}
${visits ? `<script>${SCRIPT}</script>` : ""}
</body>
</html>`;
}

/** Cada seção é um capítulo: nome à esquerda, conteúdo à direita. Itens seguidos viram uma lista. */
function chapters(lines: readonly Line[]): string {
  const all: { name: string | null; lines: Line[] }[] = [];
  for (const line of lines.filter(({ text }) => text.trim())) {
    if (line.kind === "section") all.push({ name: line.text, lines: [] });
    else (all.at(-1) ?? all[all.push({ name: null, lines: [] }) - 1])?.lines.push(line);
  }
  return all
    .filter(({ lines: content }) => content.length > 0)
    .map(({ name, lines: content }) => `<section>${name ? `<h2>${escape(name)}</h2>` : ""}<div>${blocks(content)}</div></section>`)
    .join("");
}

function blocks(lines: readonly Line[]): string {
  let html = "";
  for (const [i, { kind, text }] of lines.entries()) {
    if (kind !== "item") {
      html += `<p>${escape(text)}</p>`;
      continue;
    }
    if (lines[i - 1]?.kind !== "item") html += "<ul>";
    html += `<li>${escape(text)}</li>`;
    if (lines[i + 1]?.kind !== "item") html += "</ul>";
  }
  return html;
}

/** "Niterói | (21) 99999-1234 | ana@exemplo.com | linkedin.com/in/ana": o que dá para clicar vira link. */
export function parseContact(contact: string): { text: string; href: string | null; target: string }[] {
  return contact.split(/\s*[|·]\s*/).map((part) => part.trim()).filter(Boolean).map((text) => {
    if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(text)) return { text, href: `mailto:${text}`, target: "E-mail" };
    const digits = text.replace(/\D/g, "");
    if (/^[+()\d\s.-]+$/.test(text) && digits.length >= 10) return { text, href: `tel:${text.startsWith("+") ? "+" : ""}${digits}`, target: "Telefone" };
    const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
    if (!/\s/.test(text) && URL.canParse(url) && /^[\w-]+(\.[\w-]+)+$/.test(new URL(url).hostname)) return { text: text.replace(/^https?:\/\/(www\.)?/, ""), href: url, target: new URL(url).hostname.replace(/^www\./, "") };
    return { text, href: null, target: "" };
  });
}
