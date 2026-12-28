/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): text-reveal.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */

/** O título chega palavra por palavra, uma vez, ao abrir a tela. Só CSS: sem script ele já está lá. */
export function Revelar({ children: texto }: { children: string }) {
  return (
    <>
      {texto.split(" ").map((palavra, i) => (
        <span key={i} className="revelar" style={{ animationDelay: `${i * 60}ms` }}>
          {i > 0 && " "}
          {palavra}
        </span>
      ))}
    </>
  );
}
