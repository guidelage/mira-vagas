import type { Channel, MaterialKind, MaterialStatus } from "../../generated/prisma/enums.ts";
import type { Track } from "../opportunities/types.ts";
import type { BoardStage } from "../opportunities/stages.ts";
import type { Term } from "./ats.ts";
import type { Header } from "./header.ts";
import type { Language } from "./language.ts";
import type { FactRef, Line } from "./lines.ts";
import type { Question } from "./prompt.ts";

export type { Channel, MaterialKind, MaterialStatus };

export const KINDS = ["resume", "proposal", "dossier"] as const satisfies readonly MaterialKind[];
export const CHANNELS = ["portal", "email", "reddit_dm", "upwork", "whatsapp"] as const satisfies readonly Channel[];

/** Para vaga, o currículo; para freela, a proposta. */
export const mainKind = (track: Track): MaterialKind => (track === "job" ? "resume" : "proposal");

export const materialHref = (opportunityId: string, kind: MaterialKind) => `/material/${opportunityId}?peca=${kind}`;

export interface Piece {
  id: string;
  kind: MaterialKind;
  channel: Channel | null;
  status: MaterialStatus;
  subject: string | null;
  language: Language;
  lines: Line[];
  questions: Question[];
  /** Muda a cada versão escrita pela IA, e não a cada tecla da pessoa. */
  writtenAt: string;
  updatedAt: string;
  sentAt: string | null;
  /** A chamada que escreveu. `null` em material de exemplo. */
  written: { model: string; tokens: number; costUSD: number; seconds: number } | null;
  slug: string | null;
  publicUrl: string | null;
  publishedAt: string | null;
  tracked: boolean;
}

/** Uma peça sendo escrita, ou por que não deu. */
export interface Work {
  running: boolean;
  notice: string | null;
  error: string | null;
}

/** Tudo o que a tela Material precisa, para uma oportunidade. */
export interface Workspace {
  opportunity: { id: string; track: Track; title: string; company: string | null; source: string; url: string | null; stage: BoardStage | "dismissed" };
  profile: { id: string; name: string; sample: boolean };
  header: Header;
  facts: FactRef[];
  /** Fatos que a pessoa ainda não conferiu: ficam de fora até ela confirmar. */
  unverified: { id: string; label: string }[];
  /** O texto do anúncio, para conferir números. */
  ad: string;
  terms: Term[];
  avoid: string[];
  /** O idioma e o canal que a próxima versão usa. */
  language: Language;
  channel: Channel;
  pieces: Record<MaterialKind, Piece | null>;
  work: Record<MaterialKind, Work | null>;
  /** Quem escreve: "Gemini Helium, do Google". `null` sem chave. */
  writer: string | null;
}
