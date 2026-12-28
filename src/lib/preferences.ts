/*
 * Preferências deste navegador (tema, barra e largura da lista). Ficam em cookie para o servidor já
 * desenhar certo, sem piscar e sem script no <head>. O que é da pessoa, como o
 * corte e o perfil ativo, fica no banco.
 */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** O nome é do produto: cookie não separa porta, e outro app em localhost pode usar os mesmos nomes. */
export const COOKIES = { theme: "miravagas-theme", sidebar: "miravagas-barra", split: "miravagas-divisa" } as const;

export function parseTheme(value: string | undefined): Theme {
  return THEMES.find((theme) => theme === value) ?? "system";
}

/** Só no navegador. */
export function savePreference(name: (typeof COOKIES)[keyof typeof COOKIES], value: string): void {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

/** As telas com divisa entre a lista e o resto: quanto a coluna da esquerda ocupa, em porcentagem. */
export const DIVISOES = {
  vagas: { inicial: 42, menor: 32, maior: 58 },
  material: { inicial: 72, menor: 58, maior: 80 },
} as const;
export type Split = keyof typeof DIVISOES;

/** "vagas:45|material:70". O que não der para ler fica de fora. */
export function parseSplits(value: string | undefined): Partial<Record<Split, number>> {
  return Object.fromEntries(
    (value ?? "").split("|").flatMap((one) => {
      const [name = "", size] = one.split(":");
      const limits = Object.hasOwn(DIVISOES, name) ? DIVISOES[name as Split] : undefined;
      const part = Number(size);
      return limits && part >= limits.menor && part <= limits.maior ? [[name, part]] : [];
    }),
  );
}

/** Só no navegador. */
export function saveSplit(cookie: string, name: Split, size: number): void {
  const saved = document.cookie.split("; ").find((one) => one.startsWith(`${cookie}=`))?.slice(cookie.length + 1);
  const value = Object.entries({ ...parseSplits(saved), [name]: size }).map((pair) => pair.join(":")).join("|");
  document.cookie = `${cookie}=${value}; path=/; max-age=31536000; samesite=lax`;
}
