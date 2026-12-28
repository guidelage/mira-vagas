import assert from "node:assert/strict";
import { test } from "node:test";
import { ANY_DATE, inPeriod, limits, type Period } from "./period.ts";
import { sortBy } from "./select.ts";
import type { Pay } from "./types.ts";

const NOW = new Date(2026, 11, 28, 12).toISOString();
const ago = (days: number, hours = 0) => new Date(Date.parse(NOW) - (days * 24 + hours) * 3_600_000).toISOString();
const passes = (period: Partial<Period>, iso: string) => inPeriod({ ...ANY_DATE, ...period }, iso, NOW);

test("período em dias conta horas corridas", () => {
  assert.ok(passes({}, ago(900)));
  assert.deepEqual([passes({ kind: "1" }, ago(0, 23)), passes({ kind: "1" }, ago(1, 1)), passes({ kind: "7" }, ago(7)), passes({ kind: "7" }, ago(7, 1)), passes({ kind: "30" }, ago(29))], [true, false, true, false, true]);
});

test("intervalo inclui os dois dias, e uma data só já basta", () => {
  const day = (date: number, hour: number) => new Date(2026, 11, date, hour).toISOString();
  const range = { kind: "range", from: "2026-12-10", to: "2026-12-12" } as const;
  assert.deepEqual([day(9, 23), day(10, 0), day(12, 23), day(13, 0)].map((iso) => passes(range, iso)), [false, true, true, false]);
  assert.deepEqual([day(1, 5), day(13, 1)].map((iso) => passes({ ...range, from: "" }, iso)), [true, false]);
  assert.deepEqual([limits({ ...range, from: "", to: "" }), passes({ kind: "range" }, ago(500)), limits(range)], [false, true, true]);
});

test("ordem: nota, data e salário, sem comparar moedas", () => {
  const item = (id: string, score: number | null, days: number, pay: [number, Pay["currency"], Pay["period"]] | null) => ({ id, score, publishedAt: ago(days), pay: pay && { amount: pay[0], currency: pay[1], period: pay[2] } });
  const items = [item("sem", 90, 5, null), item("mes", 70, 1, [3_000, "BRL", "month"]), item("ano", null, 3, [60_000, "BRL", "year"]), item("dolar", 60, 2, [900, "USD", "month"]), item("projeto", 50, 4, [90_000, "BRL", "total"]), item("hora", 40, 6, [50, "BRL", "hour"])];
  const ids = (order: Parameters<typeof sortBy>[1]) => sortBy(items, order).map(({ id }) => id);
  assert.deepEqual(ids("score"), ["sem", "mes", "dolar", "projeto", "hora", "ano"]);
  assert.deepEqual(ids("recent"), ["mes", "dolar", "ano", "projeto", "sem", "hora"]);
  assert.deepEqual(ids("pay"), ["hora", "ano", "mes", "dolar", "projeto", "sem"]);
});
