import "@fontsource-variable/hanken-grotesk";
import hanken from "@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2";
import "@fontsource-variable/spline-sans-mono";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import { readPreferences } from "@/lib/request";

export const metadata: Metadata = {
  title: { default: "MiraVagas", template: "%s · MiraVagas" },
  description: "Radar pessoal de vagas e freelas que roda no seu computador.",
};

/** --fundo de tokens.css: a barra do celular segue o tema escolhido, e ela não lê variável de CSS. */
const FUNDO = { light: "#F3F5F4", dark: "#0F1211" };

export async function generateViewport(): Promise<Viewport> {
  const { theme } = await readPreferences();
  return {
    viewportFit: "cover",
    themeColor: theme === "system" ? (["light", "dark"] as const).map((tema) => ({ media: `(prefers-color-scheme: ${tema})`, color: FUNDO[tema] })) : FUNDO[theme],
  };
}

export default async function RaizLayout({ children }: { children: ReactNode }) {
  // Pedida junto com o HTML: na rede lenta, a letra certa chega antes do primeiro desenho.
  preload(hanken, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  const { theme, sidebarCollapsed, splits } = await readPreferences();
  return (
    <html
      lang="pt-BR"
      data-theme={theme === "system" ? undefined : theme}
      data-barra={sidebarCollapsed ? "recolhida" : undefined}
      style={Object.fromEntries(Object.entries(splits).map(([nome, parte]) => [`--divisa-${nome}`, `${parte}%`]))}
      // Tema e barra mudam o atributo na hora, antes de o servidor saber.
      suppressHydrationWarning
    >
      <body className="font-sans">{children}</body>
    </html>
  );
}
