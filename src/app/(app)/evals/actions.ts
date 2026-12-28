"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { cleanHistory } from "@/lib/evals/history";

/** Quantos registros saíram. O gasto de hoje nunca sai. */
export async function cleanHistoryAction(cleanup: string): Promise<number> {
  const removed = await cleanHistory(db, cleanup);
  refresh();
  return removed;
}
