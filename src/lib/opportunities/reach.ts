import { workModeIn } from "../../../services/collectors/text.ts";
import { isNear } from "../places.ts";
import type { ProfileRecord } from "../profiles/types.ts";

/** Se o trabalho está ao alcance da pessoa. Só é "away" o que com certeza está. */
export type Reach = "near" | "remote" | "unknown" | "away";

type Wants = Pick<ProfileRecord, "location" | "workModes">;

/**
 * O local e a modalidade do anúncio contra o que o perfil aceita. O que a fonte não
 * diz não elimina, e perfil sem local não separa por região.
 */
export function reachOf({ location, workModes }: Wants, ad: { location: string | null; engagement: string | null }): Reach {
  const mode = workModeIn(`${ad.location ?? ""} ${ad.engagement ?? ""}`);
  if (mode && workModes.length > 0 && !workModes.includes(mode)) return "away";
  if (mode === "remote") return "remote";
  if (!location || !ad.location) return "unknown";
  return isNear(location, ad.location) ? "near" : "away";
}
