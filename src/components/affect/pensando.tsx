"use client";

/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): thinking-loader-clean.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */

import { useEffect, useState } from "react";

const RAIOS = [0, 1, 2, 3, 4, 5, 6, 7];

/** Dentro de um botão ocupado, no lugar do ícone. */
export const Raios = () => (
  <svg viewBox="0 0 16 16" width={16} height={16} aria-hidden="true" className="pensando-raios flex-none">
    {RAIOS.map((i) => (
      <line key={i} x1="8" y1="1.75" x2="8" y2="4.75" transform={`rotate(${i * 45} 8 8)`} style={{ animationDelay: `${(i - 8) * 100}ms` }} />
    ))}
  </svg>
);

/**
 * O MiraVagas está trabalhando. As frases andam no tempo, e por isso só podem dizer o que é verdade em
 * qualquer momento da espera. A partir de 3 segundos aparece há quanto tempo está rodando.
 */
export function Pensando({ fases, intervalo = 6000, className = "" }: { fases: readonly string[]; intervalo?: number; className?: string }) {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    const inicio = Date.now();
    const relogio = setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1000)), 1000);
    return () => clearInterval(relogio);
  }, []);
  const fase = fases[Math.min(Math.floor((segundos * 1000) / intervalo), fases.length - 1)] ?? "";
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <Raios />
      <span role="status" className="min-w-0">
        <span key={fase} className="pensando-frase">
          {fase}
        </span>
      </span>
      {segundos >= 3 && <span aria-hidden="true" className="flex-none text-meta text-tinta-3">{segundos}&nbsp;s</span>}
    </span>
  );
}
