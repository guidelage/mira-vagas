import { memo } from "react";

/** Onde fica o traço base e a altura total, em pixels. */
export const BASE = 56;
export const ALTURA = 88;
const TRACOS = Array.from({ length: 101 }, (_, nota) => nota);

/** A graduação de 0 a 100, para dentro de um `svg`. Em porcentagem, então sai pronta do servidor. */
export const Escala = memo(function Escala() {
  return (
    <>
      <line x1="0" x2="100%" y1={BASE} y2={BASE} className="stroke-linha-forte" />
      {TRACOS.map((nota) => {
        const dezena = nota % 10 === 0;
        return (
          <line
            key={nota}
            x1={`${nota}%`}
            x2={`${nota}%`}
            y1={BASE}
            y2={BASE + (dezena ? 14 : nota % 5 === 0 ? 10 : 6)}
            className={`${dezena ? "stroke-tinta-3" : "stroke-linha-forte"} ${nota % 2 ? "@max-lg:hidden" : ""}`}
          />
        );
      })}
      {TRACOS.filter((nota) => nota % 10 === 0).map((nota) => (
        <text
          key={nota}
          x={`${nota}%`}
          y={ALTURA - 2}
          textAnchor="middle"
          className={`fill-tinta-3 text-legenda ${nota % 20 ? "@max-lg:hidden" : ""}`}
        >
          {nota}
        </text>
      ))}
    </>
  );
});
