import type { Prisma } from "../../generated/prisma/client.ts";

/**
 * Só o que o foco do perfil deixa passar. O filtro é na leitura: o que é do outro
 * lado continua guardado e volta às telas se o foco mudar.
 */
export const inFocus = (profileId: string) =>
  ({
    profileId,
    OR: [
      { profile: { focus: "both" } },
      { track: "job", profile: { focus: "job" } },
      { track: "gig", profile: { focus: "gig" } },
    ],
  }) satisfies Prisma.OpportunityWhereInput;
