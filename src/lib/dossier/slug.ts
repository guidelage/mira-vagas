import { randomInt } from "node:crypto";

const LETTERS = "abcdefghijkmnpqrstuvwxyz23456789";
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const randomCode = (length: number) => Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join("");

/**
 * "cobalto-saude-k3x9m2ab". O final sorteado impede que alguém ache a página por
 * palpite. Até 28 letras: também é o nome do ramo na Cloudflare, que corta ali.
 */
export function newSlug(name: string): string {
  const readable = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 18).replace(/^-+|-+$/g, "");
  return `${readable || "proposta"}-${randomCode(8)}`;
}
