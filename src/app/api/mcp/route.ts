import { after } from "next/server";
import { handleMcp } from "@/lib/api/handle";
import { db } from "@/lib/db";

export const maxDuration = 300;

export const POST = (request: Request) => handleMcp(request, { db, later: (job) => after(job) });
