import { db } from "@/lib/db";
import { loadWorkspace } from "@/lib/materials/materials";
import { fileName, resumePdf } from "@/lib/materials/pdf";

export async function GET(_: Request, { params }: RouteContext<"/material/[id]/pdf">) {
  const workspace = await loadWorkspace(db, (await params).id);
  const resume = workspace?.pieces.resume;
  if (!workspace || !resume) return new Response("Currículo não encontrado.", { status: 404 });
  const { header, opportunity } = workspace;
  const file = await resumePdf({ header, lines: resume.lines, language: resume.language, title: [header.name, opportunity.title].filter(Boolean).join(", ") });
  return new Response(new Uint8Array(file), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${fileName(resume.language, header.name, opportunity.company ?? opportunity.title)}"`,
      "cache-control": "no-store",
    },
  });
}
