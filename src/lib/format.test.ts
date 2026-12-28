import assert from "node:assert/strict";
import { test } from "node:test";
import { age, cost, dayMonthYear, duration, money, payRate, percent } from "./format.ts";

const plain = (text: string) => text.replace(/\u00a0/g, " ");
const now = "2026-12-26T12:00:00.000Z";
const ago = (ms: number) => new Date(Date.parse(now) - ms).toISOString();

test("valor sempre leva a moeda, sem centavos vazios", () => {
  assert.equal(plain(money({ amount: 14200, currency: "BRL" })), "R$ 14.200");
  assert.equal(plain(money({ amount: 3800, currency: "USD" })), "US$ 3.800");
  assert.equal(plain(money({ amount: 900, currency: "EUR" })), "€ 900");
  assert.equal(plain(money({ amount: 0.5, currency: "BRL" })), "R$ 0,50");
});

test("valor por hora e por ano dizem o período; mensal e total, não", () => {
  assert.equal(plain(payRate({ amount: 70, currency: "USD", period: "hour" })), "US$ 70/h");
  assert.equal(plain(payRate({ amount: 148000, currency: "USD", period: "year" })), "US$ 148.000/ano");
  assert.equal(plain(payRate({ amount: 14200, currency: "BRL", period: "month" })), "R$ 14.200");
});

test("custo abaixo de um dólar tem quatro casas; zero e o resto, duas", () => {
  assert.deepEqual([cost(0.598), cost(4.402), cost(0)].map(plain), ["US$ 0,5980", "US$ 4,40", "US$ 0,00"]);
  assert.equal(plain(cost(0.0028)), "US$ 0,0028");
  assert.equal(plain(cost(1.5)), "US$ 1,50");
});

test("duração e porcentagem", () => {
  assert.deepEqual([900, 9_840, 12_400, 59_600, 98_161, 120_000].map((ms) => plain(duration(ms))), ["0,9 s", "9,8 s", "12 s", "1 min", "1 min 38 s", "2 min"]);
  assert.deepEqual([percent(2, 3), percent(0, 4), percent(4, 4)], ["67%", "0%", "100%"]);
});

test("idade troca de unidade nas viradas", () => {
  assert.equal(plain(age(ago(30_000), now)), "agora");
  assert.equal(plain(age(ago(59 * 60_000), now)), "há 59 min");
  assert.equal(plain(age(ago(60 * 60_000), now)), "há 1 h");
  assert.equal(plain(age(ago(24 * 3_600_000), now)), "há 1 dia");
  assert.equal(plain(age(ago(50 * 3_600_000), now)), "há 2 dias");
});

test("data diz o ano só quando não é o corrente", () => {
  assert.equal(dayMonthYear("2026-12-17T12:00:00.000Z", now), "17 de dezembro");
  assert.equal(dayMonthYear("2025-01-05T12:00:00.000Z", now), "5 de janeiro de 2025");
});
