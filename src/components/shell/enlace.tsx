"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

/** Link de menu que sabe se a tela dele está aberta. A aparência vem de `aria-current`. */
export function Enlace({ rota, ...resto }: { rota: string } & Omit<ComponentProps<typeof Link>, "href">) {
  const atual = usePathname();
  const aqui = atual === rota || (rota !== "/" && atual.startsWith(`${rota}/`));
  return <Link href={rota} aria-current={aqui ? "page" : undefined} {...resto} />;
}
