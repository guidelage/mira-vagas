import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, type Visit } from "./gate.ts";
import { lanAddresses, planServer } from "./network.ts";
import { hashPassword, isPassword, readPassword } from "./password.ts";
import { issueSession, isSession, SESSION_SECONDS, sessionCookie } from "./session.ts";
import { cloudProblems } from "./setup.ts";
import { createThrottle, WAIT } from "./throttle.ts";

const key = Buffer.alloc(32, 3);
const PASSWORD = "senha-de-teste-1";

test("senha: aceita o resumo e o texto puro, e recusa o que não protege", () => {
  const hash = hashPassword(PASSWORD);
  assert.ok(!hash.includes(PASSWORD) && hash !== hashPassword(PASSWORD));
  for (const configured of [hash, PASSWORD]) {
    assert.equal(readPassword(configured).password, configured);
    assert.ok(isPassword(PASSWORD, configured));
    for (const wrong of ["", "senha-de-teste-2", hash]) assert.ok(!isPassword(wrong, configured) || wrong === configured, wrong);
  }
  assert.ok(!isPassword(hash, hash), "quem leu o .env não entra com o resumo");
  assert.deepEqual(readPassword(""), { password: null, problem: null });
  assert.match(readPassword("curta").problem ?? "", /curta demais/);
  assert.match(readPassword(hash.slice(0, 40)).problem ?? "", /incompleta/);
});

test("sessão: vence, não se falsifica e cai quando a senha muda", () => {
  const now = Date.UTC(2026, 11, 27);
  const session = issueSession(PASSWORD, { key, now });
  assert.ok(isSession(session, PASSWORD, { key, now }));
  assert.ok(!isSession(session, PASSWORD, { key, now: now + SESSION_SECONDS * 1_000 }));
  assert.ok(!isSession(session, "outra-senha-99", { key, now }));
  assert.ok(!isSession(session, PASSWORD, { key: Buffer.alloc(32, 4), now }));
  const [expires = "", signature = ""] = session.split(".");
  for (const forged of [undefined, "", signature, `${Number(expires) + 1}.${signature}`, `${expires}.${"A".repeat(43)}`]) assert.ok(!isSession(forged, PASSWORD, { key, now }), forged);
});

test("porta: com senha, só a entrada e os arquivos da tela abrem sem sessão", () => {
  const visit = (method: string, path: string, session?: string): Visit => ({ method, path, host: "192.168.0.10:3000", session });
  const session = issueSession(PASSWORD, { key });
  const open = (one: Visit) => decide(one, PASSWORD, { key });
  for (const [method, path] of [["GET", "/"], ["GET", "/perfis"], ["POST", "/conexoes"], ["GET", "/material/x/pdf"], ["POST", "/entrar"], ["GET", "/entrar/sessao"], ["GET", "/p/joao-abc123"], ["GET", "/pagar/AbCdEfGhIjKlMnOpQrStUv"], ["GET", "/_next/mcp"], ["GET", "/_next/data/x.json"], ["POST", "/p/a/b/evento"], ["GET", "/entrar/../perfis"]] as const) {
    assert.equal(open(visit(method, path)), "login", `${method} ${path}`);
    assert.equal(open(visit(method, path, session)), "pass", `${method} ${path}`);
  }
  for (const [method, path] of [["GET", "/entrar"], ["POST", "/entrar/sessao"], ["GET", "/_next/static/a.js"], ["GET", "/icon.svg"], ["GET", "/apple-icon.png"], ["GET", "/manifest.webmanifest"], ["GET", "/icones/miravagas-192.png"], ["POST", "/p/joao-abc123/evento"], ["GET", "/api/v1"]] as const) {
    assert.equal(open(visit(method, path)), "pass", `${method} ${path}`);
  }
});

test("porta: sem senha, só este computador, e site que se passa por ele não entra", () => {
  const from = (host: string | null) => decide({ method: "GET", path: "/", host, session: undefined }, null);
  for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "mira.localhost:3000"]) assert.equal(from(host), "pass", host);
  for (const host of [null, "192.168.0.10:3000", "site-ruim.example", "localhost.site-ruim.example", "127.0.0.1.nip.io:3000"]) assert.equal(from(host), "away", String(host));
});

test("nuvem: sem senha nada abre, nem com o nome deste computador nem pela API", () => {
  for (const [path, host] of [["/", "localhost:3000"], ["/", "mira.vercel.app"], ["/api/v1", "mira.vercel.app"], ["/entrar", "mira.vercel.app"]] as const) {
    assert.equal(decide({ method: "GET", path, host, session: undefined }, null, undefined, true), "setup", path);
  }
  assert.equal(decide({ method: "GET", path: "/", host: "localhost:3000", session: undefined }, PASSWORD, { key }, true), "login");
  assert.match(readPassword("", true).problem ?? "", /MIRA_SENHA/);
  assert.match(readPassword("oito1234", true).problem ?? "", /12 caracteres/);
  assert.equal(readPassword(PASSWORD, true).password, PASSWORD);
});

test("nuvem: diz de uma vez tudo o que falta, e no computador não cobra nada", (t) => {
  const names = ["MIRA_SENHA", "MIRA_SECRET", "DATABASE_URL"] as const;
  const before = names.map((name) => process.env[name]);
  t.after(() => names.forEach((name, at) => (before[at] === undefined ? delete process.env[name] : (process.env[name] = before[at]))));
  for (const name of names) delete process.env[name];
  assert.deepEqual(cloudProblems(false), []);
  assert.deepEqual(cloudProblems(true).map((problem) => names.filter((name) => problem.includes(name))), [["MIRA_SENHA"], ["MIRA_SECRET"], ["DATABASE_URL"]]);
  Object.assign(process.env, { MIRA_SENHA: PASSWORD, MIRA_SECRET: "x".repeat(32), DATABASE_URL: "postgresql://a:b@c.example/d" });
  assert.deepEqual(cloudProblems(true), []);
});

test("cookie: fora do alcance de script e de formulário alheio, e Secure em https", () => {
  assert.match(sessionCookie("x", true), /^miravagas-sessao=x; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Lax; Secure$/);
  assert.ok(!sessionCookie("x", false).includes("Secure"), "em http o navegador jogaria fora");
});

test("tentativas: cinco e depois uma por minuto", () => {
  let now = 0;
  const throttle = createThrottle(() => now);
  assert.deepEqual(Array.from({ length: 6 }, () => throttle.take()), [true, true, true, true, true, false]);
  now += WAIT;
  assert.deepEqual([throttle.take(), throttle.take()], [true, false]);
  throttle.reset();
  assert.ok(throttle.take());
});

test("rede: só escuta com senha que valha, e mostra o endereço que o celular alcança", () => {
  const card = (address: string, internal = false) => [{ address, internal, family: "IPv4" as const, netmask: "", mac: "", cidr: null }];
  const found = lanAddresses({ "vEthernet (WSL)": card("172.20.0.1"), "Loopback Pseudo": card("127.0.0.1", true), Ethernet: card("10.0.0.5"), "Wi-Fi": card("192.168.0.10"), Sem: card("169.254.1.1") });
  assert.deepEqual(found, ["192.168.0.10", "10.0.0.5"]);
  const addresses = () => found;
  assert.deepEqual(planServer("start", { MIRA_SENHA: PASSWORD }, addresses), { host: "0.0.0.0", addresses: found, problem: null });
  assert.equal(planServer("dev", { MIRA_SENHA: PASSWORD }, addresses).host, "127.0.0.1", "o modo dev responde antes da senha");
  assert.deepEqual(planServer("start", {}, addresses), { host: "127.0.0.1", addresses: [], problem: null });
  const weak = planServer("start", { MIRA_SENHA: "1234" }, addresses);
  assert.equal(weak.host, "127.0.0.1");
  assert.ok(weak.problem);
});
