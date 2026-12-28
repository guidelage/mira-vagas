import type { ReactNode, Ref } from "react";
import { Janela, type AlcaDaJanela } from "../janela";

/** A ficha à direita, por cima da lista. */
export const Gaveta = ({ aoFechar, children, ref }: { aoFechar: () => void; children: ReactNode; ref?: Ref<AlcaDaJanela> }) => (
  <Janela titulo="titulo-folha" aoFechar={aoFechar} className="gaveta" ref={ref}>
    {children}
  </Janela>
);
