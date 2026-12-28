"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useId, useSyncExternalStore } from "react";
import { COOKIES, parseTheme, savePreference, type Theme } from "@/lib/preferences";
import { Segmentado } from "../segmentado";

const EVENTO = "mira:tema";

const OPCOES = [
  { valor: "system", rotulo: "Tema do sistema", icone: <Monitor size={16} /> },
  { valor: "light", rotulo: "Tema claro", icone: <Sun size={16} /> },
  { valor: "dark", rotulo: "Tema escuro", icone: <Moon size={16} /> },
] as const;

function assinar(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  return () => window.removeEventListener(EVENTO, avisar);
}

function mudar(tema: Theme) {
  const raiz = document.documentElement;
  // Sem isto, botão com transição de cor atravessa a troca com a cor do tema anterior.
  raiz.dataset.trocandoTema = "";
  requestAnimationFrame(() => requestAnimationFrame(() => delete raiz.dataset.trocandoTema));
  if (tema === "system") delete raiz.dataset.theme;
  else raiz.dataset.theme = tema;
  savePreference(COOKIES.theme, tema);
  window.dispatchEvent(new Event(EVENTO));
}

/** O atributo no <html> é a fonte da verdade: o controle da barra e o do celular concordam. */
export function Tema({ inicial, className }: { inicial: Theme; className?: string }) {
  const nome = useId();
  const tema = useSyncExternalStore(
    assinar,
    () => parseTheme(document.documentElement.dataset.theme),
    () => inicial,
  );
  return <Segmentado nome={nome} legenda="Tema" opcoes={OPCOES} valor={tema} aoMudar={mudar} className={className} />;
}
