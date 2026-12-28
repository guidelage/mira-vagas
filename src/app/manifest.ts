import type { MetadataRoute } from "next";

/** Salvo na tela inicial do celular, o MiraVagas abre em janela própria. */
export default function manifest(): MetadataRoute.Manifest {
  // --fundo do tema escuro (tokens.css): é o fundo do ícone, e o manifesto não lê variável de CSS.
  const fundo = "#0F1211";
  return {
    id: "/",
    name: "MiraVagas",
    short_name: "MiraVagas",
    description: "Radar pessoal de vagas e freelas.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: fundo,
    theme_color: fundo,
    icons: [
      { src: "/icones/miravagas-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/miravagas-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/miravagas-recorte-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
