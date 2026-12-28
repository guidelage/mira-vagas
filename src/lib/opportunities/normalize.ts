/** Sem acento, pontuação nem maiúscula. Fica à parte de dedupe.ts porque a tela também usa. */
export const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
