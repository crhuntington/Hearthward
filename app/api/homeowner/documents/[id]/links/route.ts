import { NextResponse } from "next/server";
import { isValidShareEmail } from "@/lib/documents";
import {
  createDocumentToken,
  documentApiSharePath,
  documentSharePath,
  hashDocumentToken,
  jsonError,
  linkExpiryIso,
  loadDocumentForUser,
  queueDocumentEmailNotice,
  requireDocumentHousehold,
} from "@/lib/documents-server";
import { getLiveAppUrl } from "@/lib/app-url";
import { isTestMode } from "@/lib/test-mode";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireDocumentHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const document = await loadDocumentForUser(auth, id);
  if (!document) return jsonError("Document not found.", 404);
  if (!document.file_name && !document.storage_path && !document.file_data) {
    return jsonError("Upload a file before sharing this document.", 400);
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const channel = typeof body.channel === "string" ? body.channel : "link";
  const sentTo = typeof body.to === "string" ? body.to.trim() : typeof body.sent_to === "string" ? body.sent_to.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if ((channel === "email" || channel === "agent" || channel === "lender") && sentTo && !isValidShareEmail(sentTo)) {
    return jsonError("Enter a valid email address.", 400);
  }
  if (channel === "email" && !isValidShareEmail(sentTo)) {
    return jsonError("Enter a valid email address.", 400);
  }

  const token = createDocumentToken();
  const tokenHash = hashDocumentToken(token);
  const expiresAt = linkExpiryIso();

  const { data, error } = await auth.supabase
    .from("document_links")
    .insert({
      document_id: document.id,
      home_id: document.home_id,
      created_by: auth.user.id,
      sent_to: sentTo || null,
      token_hash: tokenHash,
      expires_at: expiresAt,
    })
    .select("id, document_id, home_id, sent_to, expires_at, created_at")
    .single();
  if (error || !data) return jsonError("Unable to create a private link.", 500);

  const origin = new URL(request.url).origin || getLiveAppUrl();
  const url = `${origin}${documentSharePath(token)}`;
  const apiUrl = `${origin}${documentApiSharePath(token)}`;

  let notice = { sent: false, queued: false, test_mode: isTestMode() };
  if (channel === "email" || channel === "agent" || channel === "lender") {
    notice = queueDocumentEmailNotice({
      to: sentTo,
      documentName: document.name,
      url,
      message,
    });
  }

  return NextResponse.json({
    link: data,
    token,
    url,
    api_url: apiUrl,
    expires_at: expiresAt,
    attachment: false,
    email: notice,
  });
}
