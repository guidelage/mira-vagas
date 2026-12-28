import type { ReactNode } from "react";
import { Abas } from "@/components/shell/abas";
import { BarraLateral, type Contagens } from "@/components/shell/barra-lateral";
import { Conta } from "@/components/shell/conta";
import { Indicador } from "@/components/shell/indicador";
import { Marca } from "@/components/shell/marca";
import { Perfil } from "@/components/shell/perfil";
import { readPassword } from "@/lib/access/password";
import { readPreferences } from "@/lib/request";
import { loadProfiles, loadSidebar } from "@/lib/shell";

/** Vale para as ações de todas as telas: coletar e dar nota seguem depois da resposta. Só a Vercel lê isto. */
export const maxDuration = 300;

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [{ theme, sidebarCollapsed }, { profiles, active }] = await Promise.all([readPreferences(), loadProfiles()]);
  const barra = active && (await loadSidebar(active));
  const escolha = { perfis: profiles.map(({ id, name }) => ({ id, name })) };
  const indicador = <Indicador fontes={barra?.sources} />;
  const conta = <Conta comSenha={readPassword().password !== null} />;
  const contagens: Contagens = {
    ...(barra && { "/vagas": { total: barra.aboveCutoff, texto: "acima do corte" } }),
    ...(barra?.unverified && { "/perfis": { total: barra.unverified, texto: barra.unverified === 1 ? "fato para conferir" : "fatos para conferir", novidade: true } }),
  };
  return (
    <div data-moldura className="bg-fundo max-mesa:flex max-mesa:min-h-dvh max-mesa:flex-col mesa:grid mesa:fixed mesa:inset-0 mesa:grid-cols-[auto_minmax(0,1fr)] mesa:grid-rows-[minmax(0,1fr)] mesa:overflow-hidden">
      <BarraLateral perfil={active && <Perfil {...escolha} ativo={active.id} />} contagens={contagens} indicador={indicador} conta={conta} tema={theme} recolhida={sidebarCollapsed} />
      <header className="flex items-center justify-between gap-2 bg-fundo px-2 py-1 mesa:hidden">
        <Marca className="flex-none" />
        {active && <Perfil {...escolha} ativo={active.id} compacta />}
      </header>
      <main className="relative min-w-0 max-mesa:bg-fundo max-mesa:flex max-mesa:flex-1 max-mesa:flex-col max-mesa:pb-[calc(53px+max(0.25rem,env(safe-area-inset-bottom)))] mesa:min-h-0 mesa:my-2 mesa:mr-2 mesa:rounded-janela mesa:shadow-contorno mesa:overflow-hidden">{children}</main>
      <Abas tema={theme} contagens={contagens} indicador={indicador} conta={conta} />
    </div>
  );
}
