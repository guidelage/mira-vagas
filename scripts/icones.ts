/*
 * Desenha os ícones do celular a partir de src/app/icon.svg e dos tokens. Rode de novo quando
 * um dos dois mudar: npm run icones
 * O sharp vem com o Next.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

process.chdir(resolve(import.meta.dirname, ".."));
const css = readFileSync("src/app/tokens.css", "utf8");
const icone = readFileSync("src/app/icon.svg", "utf8");

/** O valor de um token no tema escuro, que é o do ícone de aplicativo. */
function token(name: string): string {
  const dark = css.match(new RegExp(`--${name}: light-dark\\(#\\w{6}, (#\\w{6})\\)`))?.[1];
  if (!dark) throw new Error(`Falta --${name} em tokens.css.`);
  return dark;
}
/** Um dos dois traçados do símbolo: `t` são os quatro traços em tinta, `i` é o índice. */
function tracado(classe: "t" | "i"): string {
  const d = icone.match(new RegExp(`class="${classe}" d="([^"]+)"`))?.[1];
  if (!d) throw new Error(`Falta o traçado ${classe} em icon.svg.`);
  return d;
}

/** `parte` é quanto do quadro a grade de 16 ocupa. */
async function app(file: string, size: number, parte: number, canto = 0) {
  const margem = 8 * (1 - parte);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 16 16"><rect width="16" height="16" rx="${canto}" fill="${token("fundo")}"/><g transform="translate(${margem} ${margem}) scale(${parte})"><path fill="${token("tinta")}" d="${tracado("t")}"/><path fill="${token("acao")}" d="${tracado("i")}"/></g></svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(file);
}

mkdirSync("public/icones", { recursive: true });
await app("src/app/apple-icon.png", 180, 0.66); // o iOS arredonda sozinho
await app("public/icones/miravagas-192.png", 192, 0.66, 3.5);
await app("public/icones/miravagas-512.png", 512, 0.66, 3.5);
await app("public/icones/miravagas-recorte-512.png", 512, 0.54); // o Android corta até um círculo de 80%
