import { NextResponse } from "next/server";
import { DOCUMENT_LINK_EXPIRED } from "@/lib/documents";
import { resolveSharedDocument } from "@/lib/documents-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { token } = await context.params;
  const resolved = await resolveSharedDocument(decodeURIComponent(token));
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.error || DOCUMENT_LINK_EXPIRED }, { status: resolved.status });
  }

  const url = new URL(request.url);
  const wantsJson = url.searchParams.get("format") === "json" || (request.headers.get("accept") || "").includes("application/json");
  if (wantsJson) {
    return NextResponse.json({
      document: {
        id: resolved.document.id,
        name: resolved.document.name,
        file_name: resolved.document.file_name,
        mime_type: resolved.document.mime_type,
        file_size: resolved.document.file_size,
        size_bytes: resolved.document.size_bytes,
      },
      signed_url: resolved.signedUrl,
      file_data: resolved.document.storage_path ? null : resolved.document.file_data ?? null,
    });
  }

  if (resolved.signedUrl) {
    return NextResponse.redirect(resolved.signedUrl, 302);
  }
  if (resolved.document.file_data) {
    return NextResponse.redirect(new URL(`/shared-doc/${encodeURIComponent(token)}`, url.origin), 302);
  }
  return NextResponse.json({ error: DOCUMENT_LINK_EXPIRED }, { status: 410 });
}
