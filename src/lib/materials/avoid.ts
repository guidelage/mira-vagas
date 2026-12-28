/* A lista negra de texto, conferida no servidor e no navegador. */

const flat = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’‘]/g, "'").toLowerCase();
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Os termos da lista que o texto usa. Palavra inteira, sem contar acento nem maiúscula. */
export function findAvoided(text: string, list: readonly string[]): string[] {
  const target = flat(text);
  return list.filter((term) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(flat(term)).replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])`, "u").test(target));
}
