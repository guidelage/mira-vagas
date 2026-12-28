import { freelas99 } from "./plugins/freelas99.ts";
import { gupy } from "./plugins/gupy.ts";
import { hackernews } from "./plugins/hackernews.ts";
import { linkedin } from "./plugins/linkedin.ts";
import { reddit } from "./plugins/reddit.ts";
import { himalayas } from "./plugins/himalayas.ts";
import { remoteok } from "./plugins/remoteok.ts";
import { remotive } from "./plugins/remotive.ts";
import { riovagas } from "./plugins/riovagas.ts";
import { vagas } from "./plugins/vagas.ts";
import { weworkremotely } from "./plugins/weworkremotely.ts";
import type { SourceId } from "./sources.ts";
import type { CollectorPlugin } from "./types.ts";

/** Fonte nova: uma linha em sources.ts, um arquivo em plugins/ e uma linha aqui. */
export const PLUGINS: Record<SourceId, CollectorPlugin> = { gupy, linkedin, vagas, riovagas, freelas99, himalayas, weworkremotely, remotive, remoteok, hackernews, reddit };
