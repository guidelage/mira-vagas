import type { Track } from "../../src/generated/prisma/enums.ts";

/*
 * As fontes, como dado puro: a tela também lê esta lista. Quem sabe ler cada uma
 * está em plugins/, com o mesmo id.
 */

export interface Source {
  id: string;
  name: string;
  /** Que mundo ela cobre. Fonte só de freela some para quem procura só vaga, e vice-versa. */
  tracks: readonly Track[];
  about: string;
  home: string;
  /** Só anuncia neste estado. */
  state?: string;
  /** Lê melhor com a credencial da pessoa, mas funciona sem ela. */
  takesAccess?: true;
}

export const SOURCES = [
  { id: "gupy", name: "Gupy", tracks: ["job"], about: "Vagas de empresas do Brasil todo", home: "https://portal.gupy.io" },
  { id: "linkedin", name: "LinkedIn", tracks: ["job"], about: "Vagas abertas a visitante, sem login", home: "https://www.linkedin.com/jobs" },
  { id: "vagas", name: "Vagas.com", tracks: ["job"], about: "Vagas do Brasil todo", home: "https://www.vagas.com.br" },
  { id: "riovagas", name: "RioVagas", tracks: ["job"], about: "Vagas no estado do Rio", home: "https://riovagas.com.br", state: "RJ" },
  { id: "freelas99", name: "99Freelas", tracks: ["gig"], about: "Projetos no Brasil, de qualquer área", home: "https://www.99freelas.com.br" },
  { id: "himalayas", name: "Himalayas", tracks: ["job", "gig"], about: "Remoto, aberto a quem mora no Brasil", home: "https://himalayas.app" },
  { id: "weworkremotely", name: "We Work Remotely", tracks: ["job", "gig"], about: "Remoto, em inglês", home: "https://weworkremotely.com" },
  { id: "remotive", name: "Remotive", tracks: ["job", "gig"], about: "Remoto, em inglês", home: "https://remotive.com" },
  { id: "remoteok", name: "Remote OK", tracks: ["job", "gig"], about: "Remoto, em inglês", home: "https://remoteok.com" },
  { id: "hackernews", name: "Hacker News", tracks: ["job", "gig"], about: "Tecnologia, em inglês", home: "https://news.ycombinator.com" },
  { id: "reddit", name: "Reddit", tracks: ["gig"], about: "r/forhire, r/hiring, r/AI_Agents e r/freelance_forhire", home: "https://www.reddit.com", takesAccess: true },
] as const satisfies readonly Source[];

export type SourceId = (typeof SOURCES)[number]["id"];

export const findSource = (id: string): (Source & { id: SourceId }) | undefined => SOURCES.find((source) => source.id === id);
