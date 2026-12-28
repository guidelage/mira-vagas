import assert from "node:assert/strict";
import { test } from "node:test";
import { databaseUrl, driverUrl, migrationUrl, providerOf } from "../src/lib/db/url.ts";
import { schemaFor } from "./db.ts";
import { withVariable } from "./env-file.ts";

test("um schema só, com o provider do endereço", () => {
  const base = 'generator client {\n  provider = "prisma-client"\n}\n\ndatasource db {\n  provider = "sqlite"\n}\n';
  assert.match(schemaFor("postgresql", base), /datasource db \{\s+provider = "postgresql"/);
  assert.match(schemaFor("postgresql", base), /provider = "prisma-client"/);
  assert.match(schemaFor("sqlite"), /datasource db \{\s+provider = "sqlite"/);
  assert.deepEqual(["postgresql://a@b/c", "postgres://a@b/c", "file:./dados/mira.db"].map((url) => providerOf(databaseUrl(url))), ["postgresql", "postgresql", "sqlite"]);
  assert.throws(() => databaseUrl("mysql://pessoa:segredo@b/c"), (error: Error) => /postgresql/.test(error.message) && !/segredo/.test(error.message));
});

test("nuvem: recusa SQLite, e as tabelas vão pela conexão direta", () => {
  const [pooler, direct] = ["postgresql://a:b@x.pooler.supabase.com:6543/postgres", "postgresql://a:b@x.pooler.supabase.com:5432/postgres"];
  assert.throws(() => databaseUrl("file:./dados/mira.db", true), /DATABASE_URL/);
  assert.equal(databaseUrl(pooler, true), pooler);
  assert.equal(migrationUrl(direct, pooler), direct);
  assert.equal(migrationUrl("", pooler), pooler);
  assert.equal(migrationUrl(direct, "file:./x.db"), "file:./x.db", "com SQLite a DIRECT_URL esquecida não vale");
  assert.throws(() => migrationUrl("mysql://a:segredo@b/c", pooler), (error: Error) => /DIRECT_URL/.test(error.message) && !/segredo/.test(error.message));
});

test("Postgres de fora sempre cifrado, e o que a pessoa escreveu fica", () => {
  const remote = "postgresql://postgres.abc:p%40ss@aws-0.pooler.supabase.com:6543/postgres";
  assert.equal(driverUrl(remote), `${remote}?sslmode=require&uselibpqcompat=true`);
  assert.equal(driverUrl(`${remote}?pgbouncer=true`), `${remote}?pgbouncer=true&sslmode=require&uselibpqcompat=true`);
  assert.equal(driverUrl(`${remote}?sslmode=require`), `${remote}?sslmode=require&uselibpqcompat=true`);
  for (const kept of [`${remote}?sslmode=verify-full`, `${remote}?sslmode=disable`, "postgresql://a:b@localhost:5432/mira", "postgresql://a:b@db:5432/mira", "postgresql://a:b@127.0.0.1/mira"]) assert.equal(driverUrl(kept), kept);
});

test(".env: troca só a linha pedida e guarda os comentários", () => {
  const file = '# banco\nDATABASE_URL="file:./x.db"\n# MIRA_SENHA=""\nMIRA_SENHA=antiga\nMIRA_SECRET="s"\n';
  assert.equal(withVariable(file, "MIRA_SENHA", "nova"), '# banco\nDATABASE_URL="file:./x.db"\n# MIRA_SENHA=""\nMIRA_SENHA="nova"\nMIRA_SECRET="s"\n');
  assert.equal(withVariable(file, "MIRA_SENHA", null), '# banco\nDATABASE_URL="file:./x.db"\n# MIRA_SENHA=""\nMIRA_SECRET="s"\n');
  assert.equal(withVariable("", "MIRA_SENHA", "x"), 'MIRA_SENHA="x"\n');
  assert.equal(withVariable("A=1", "MIRA_SENHA", "x"), 'A=1\nMIRA_SENHA="x"\n');
});
