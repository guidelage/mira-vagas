import type { RunStatus } from "../../generated/prisma/enums.ts";
import type { Db } from "../db/client.ts";
import type { Focus } from "../profiles/types.ts";
import { INTERRUPTED, STALE } from "./collect.ts";
import { sourcesFor, whyIdle, type Idle } from "./sources.ts";

const DAY = 86_400_000;

export interface SourcesStatus {
  online: number;
  total: number;
  /** Fim da última coleta, ou `null` se nenhuma rodou. */
  lastRun: string | null;
}

/** Uma fonte está no ar quando a última execução dela deu certo. As paradas de propósito não entram na conta. */
export function summarize(sources: readonly SourceHealth[]): SourcesStatus {
  const last = sources.flatMap((source) => (source.idle === null && source.last) || []);
  const finished = last.flatMap(({ finishedAt }) => finishedAt ?? []).map(Date.parse);
  return {
    online: last.filter(({ status }) => status === "ok").length,
    total: last.length,
    lastRun: finished.length > 0 ? new Date(Math.max(...finished)).toISOString() : null,
  };
}

export interface SourceRun {
  id: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  found: number;
  inserted: number;
  /** Na falha, o motivo. Em coleta que deu certo, o que faltou. */
  problem: string | null;
}

export interface SourceHealth {
  id: string;
  name: string;
  about: string;
  home: string;
  /** Parada de propósito, e não por falha. */
  idle: Idle | null;
  /** As execuções das últimas 24 horas, da mais nova para a mais antiga. */
  runs: SourceRun[];
  /** A última que terminou, mesmo que antes disso. */
  last: SourceRun | null;
}

/** Uma linha por fonte do foco, sobre as mesmas 24 horas. */
export async function loadSources(db: Db, { id: profileId, focus }: { id: string; focus: Focus }, now: Date): Promise<SourceHealth[]> {
  const sources = sourcesFor(focus);
  const where = { profileId, collector: { in: sources.map(({ id }) => id as string) } };
  const [profile, recent, latest] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { id: profileId }, select: { location: true } }),
    db.collectorRun.findMany({ where: { ...where, startedAt: { gte: new Date(now.getTime() - DAY) } }, orderBy: { startedAt: "desc" } }),
    db.collectorRun.findMany({ where: { ...where, status: { not: "running" } }, distinct: ["collector"], orderBy: { startedAt: "desc" } }),
  ]);
  return sources.map(({ id, name, about, home, ...source }) => {
    const last = latest.find((run) => run.collector === id);
    return {
      id, name, about, home,
      idle: whyIdle({ id, name, about, home, ...source }, profile),
      runs: recent.filter((run) => run.collector === id).map((run) => toRun(run, now)),
      last: last ? toRun(last, now) : null,
    };
  });
}

type Row = Awaited<ReturnType<Db["collectorRun"]["findMany"]>>[number];

function toRun(row: Row, now: Date): SourceRun {
  const interrupted = row.status === "running" && now.getTime() - row.startedAt.getTime() > STALE;
  return {
    id: row.id,
    status: interrupted ? "failed" : row.status,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    found: row.found,
    inserted: row.inserted,
    problem: interrupted ? INTERRUPTED : row.error,
  };
}
