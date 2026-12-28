import type { ReactNode } from "react";
import { Abas } from "@/components/shell/abas";
import { BarraLateral } from "@/components/shell/barra-lateral";
import { Indicador } from "@/components/shell/indicador";
import { Marca } from "@/components/shell/marca";
import { Perfil } from "@/components/shell/perfil";
import { readPreferences } from "@/lib/request";
import { loadProfiles, loadSidebar } from "@/lib/shell";

/** Vale para as ações de todas as telas: coletar e dar nota seguem depois da resposta. Só a Vercel lê isto. */
export const maxDuration = 300;

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [{ theme, sidebarCollapsed }, { profiles, active }] = await Promise.all([readPreferences(), loadProfiles()]);
  const barra = active && (await loadSidebar(active));
  const perfil = active && <Perfil perfis={profiles.map(({ id, name }) => ({ id, name }))} ativo={active.id} />;
  const indicador = <Indicador fontes={barra?.sources} />;
  return (
    <div className="max-mesa:flex max-mesa:min-h-dvh max-mesa:flex-col mesa:grid mesa:h-dvh mesa:grid-cols-[auto_minmax(0,1fr)] mesa:grid-rows-[minmax(0,1fr)] mesa:overflow-hidden">
      <BarraLateral
        perfil={perfil}
        contagens={barra ? { "/": { total: barra.aboveCutoff, texto: "acima do corte" } } : {}}
        indicador={indicador}
        tema={theme}
        recolhida={sidebarCollapsed}
      />
      <header className="flex items-center border-b border-linha px-2 py-1 mesa:hidden">
        <Marca />
      </header>
      <main className="relative min-w-0 bg-fundo max-mesa:flex max-mesa:flex-1 max-mesa:flex-col max-mesa:pb-[calc(3.3125rem+max(0.25rem,env(safe-area-inset-bottom)))] mesa:min-h-0 mesa:border-l mesa:border-linha mesa:overflow-hidden">{children}</main>
      <Abas tema={theme} perfil={perfil} indicador={indicador} />
    </div>
  );
}
