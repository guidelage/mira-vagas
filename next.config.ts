import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  // Em desenvolvimento o Next escreve no terminal os argumentos de cada ação, e um deles é a chave de API.
  logging: { serverFunctions: false },
  // Currículo em PDF passa fácil de 1 MB. O limite do arquivo é conferido em lib/resume/read.ts.
  experimental: { serverActions: { bodySizeLimit: "9mb" } },
  // O leitor de DOCX e o gerador de PDF carregam arquivos próprios em tempo de execução.
  serverExternalPackages: ["mammoth", "pdfkit"],
  // Lidos do disco na hora do pedido: a Vercel só leva o que o build consegue rastrear.
  outputFileTracingIncludes: {
    "/api/v1/*": ["./skills/**/*.md"],
    "/api/mcp": ["./skills/**/*.md"],
    "/material/*/pdf": ["./node_modules/pdfkit/js/data/*"],
  },
};

export default config;
