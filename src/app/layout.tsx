import "@fontsource-variable/hanken-grotesk";
import "@fontsource-variable/spline-sans-mono";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { readPreferences } from "@/lib/request";

export const metadata: Metadata = {
  title: { default: "MiraVagas", template: "%s · MiraVagas" },
  description: "Radar pessoal de vagas e freelas que roda no seu computador.",
};

export const viewport: Viewport = { viewportFit: "cover" };

export default async function RaizLayout({ children }: { children: ReactNode }) {
  const { theme, sidebarCollapsed } = await readPreferences();
  return (
    <html
      lang="pt-BR"
      data-theme={theme === "system" ? undefined : theme}
      data-barra={sidebarCollapsed ? "recolhida" : undefined}
      // Tema e barra mudam o atributo na hora, antes de o servidor saber.
      suppressHydrationWarning
    >
      <body className="font-sans">{children}</body>
    </html>
  );
}
