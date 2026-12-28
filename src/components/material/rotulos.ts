import type { Channel, MaterialKind } from "@/lib/materials/types";
import type { Track } from "@/lib/opportunities/types";

/** O mesmo texto tem nome diferente: freela recebe proposta; vaga, mensagem. */
export const nomeDaPeca = (kind: MaterialKind, track: Track) =>
  ({ resume: "Currículo", proposal: track === "gig" ? "Proposta" : "Mensagem", dossier: "Dossiê" })[kind];

export const CANAIS: Record<Channel, string> = {
  portal: "Site da vaga",
  email: "E-mail",
  reddit_dm: "Mensagem direta",
  upwork: "Plataforma de freela",
  whatsapp: "WhatsApp",
};
