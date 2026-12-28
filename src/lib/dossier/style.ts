/*
 * O visual do dossiê. É da pessoa, e não do MiraVagas: sem régua, sem símbolo e com cor
 * própria. Papel branco, tinta quase preta e um tijolo só para o que se clica.
 * Regras em DESIGN.md, 6.6.
 */

export const PALETTE = `:root{color-scheme:light dark;
--papel:light-dark(#FFFFFF,#161514);--tinta:light-dark(#1A1918,#ECEAE7);--tinta-2:light-dark(#57534F,#B4AFA9);
--linha:light-dark(#DDD9D5,#34312E);--acao:light-dark(#8A3419,#E3A48E);--acao-texto:light-dark(#FFFFFF,#2A0F06)}`;

export const STYLE = `*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--papel);color:var(--tinta);font:400 1.0625rem/1.55 "Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%;overflow-wrap:anywhere}
header,main,footer{max-width:62rem;margin-inline:auto;padding-inline:1.25rem}
header{padding-top:2rem;padding-bottom:3rem}
.quem,.para{color:var(--tinta-2)}
h1{margin:2.5rem 0 1rem;max-width:20ch;font-size:clamp(2.125rem,6.5vw,3.5rem);font-weight:600;line-height:1.06;letter-spacing:-.028em;text-wrap:balance}
section{padding-block:1.75rem 2rem;border-top:1px solid var(--linha)}
h2{margin-bottom:.75rem;font-size:1.0625rem;font-weight:600;line-height:1.35;text-wrap:balance}
section p{max-width:62ch;text-wrap:pretty}
section p+p,section ul+p,section p+ul{margin-top:.75rem}
section ul{list-style:none;max-width:62ch}
section li{padding-block:.625rem;border-top:1px solid var(--linha)}
section li:first-child{padding-top:0;border-top:0}
footer{padding-block:2rem 4rem;border-top:2px solid var(--tinta)}
footer h2{font-size:1.75rem;letter-spacing:-.02em;margin-bottom:.25rem}
footer ul{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1.25rem;list-style:none}
footer a{display:inline-flex;align-items:center;min-height:48px;padding:.5rem 1.125rem;border:1px solid var(--acao);border-radius:6px;color:var(--acao);font-weight:600;text-decoration:none}
footer li:first-child a{background:var(--acao);color:var(--acao-texto)}
footer a:hover{text-decoration:underline;text-underline-offset:3px}
a:focus-visible{outline:2px solid var(--acao);outline-offset:3px}
@media(min-width:48rem){header,main,footer{padding-inline:2.5rem}header{padding-top:3rem;padding-bottom:4.5rem}
section{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,7fr);gap:2.5rem;padding-block:2rem 2.75rem}h2{margin-bottom:0}section:not(:has(h2)){display:block}}
@media print{footer a{border:0;padding:0;background:none!important;color:inherit!important}}`;
