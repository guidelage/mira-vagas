/*
 * Preferências deste navegador (tema e barra). Ficam em cookie para o servidor já
 * desenhar certo, sem piscar e sem script no <head>. O que é da pessoa, como o
 * corte e o perfil ativo, fica no banco.
 */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** O nome é do produto: cookie não separa porta, e outro app em localhost pode usar os mesmos nomes. */
export const COOKIES = { theme: "miravagas-theme", sidebar: "miravagas-barra" } as const;

export function parseTheme(value: string | undefined): Theme {
  return THEMES.find((theme) => theme === value) ?? "system";
}

/** Só no navegador. */
export function savePreference(name: (typeof COOKIES)[keyof typeof COOKIES], value: string): void {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}
