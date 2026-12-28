import { SOURCES, type Source, type SourceId } from "../../../services/collectors/sources.ts";
import { stateOf } from "../places.ts";
import { tracksOf, type Focus } from "../profiles/types.ts";

export type FocusSource = Source & { id: SourceId };

/** As fontes que têm o que o perfil procura. */
export const sourcesFor = (focus: Focus): FocusSource[] =>
  SOURCES.filter(({ tracks }) => tracksOf(focus).some((track) => (tracks as readonly string[]).includes(track)));

/** Por que uma fonte fica parada para este perfil, sem ser falha dela: só anuncia em outro estado. */
export type Idle = "state";

export function whyIdle(source: Source, { location }: { location: string | null }): Idle | null {
  const state = stateOf(location);
  return source.state && state && state !== source.state ? "state" : null;
}
