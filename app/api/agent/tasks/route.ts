import { NextResponse } from "next/server";
import { requireAgent } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await auth.supabase
    .from("agent_tasks")
    .select("*")
    .eq("agent_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load tasks." }, { status: 500 });
  return NextResponse.json({ tasks: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return NextResponse.json({ error: "Task text is required." }, { status: 400 });

  const { data, error } = await auth.supabase
    .from("agent_tasks")
    .insert({
      agent_id: auth.user.id,
      client_id: typeof body.client_id === "string" ? body.client_id : null,
      client_name: typeof body.client_name === "string" ? body.client_name : null,
      text,
      due_date: typeof body.due_date === "string" && body.due_date ? body.due_date : null,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: "Unable to save the task." }, { status: 500 });
  return NextResponse.json({ task: data });
}

export async function PATCH(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Task id is required." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (typeof body.text === "string") patch.text = body.text.trim();
  if (body.client_id !== undefined) patch.client_id = body.client_id;
  if (body.client_name !== undefined) patch.client_name = body.client_name;
  if (body.due_date !== undefined) patch.due_date = body.due_date || null;
  if (body.done === true) patch.done_at = new Date().toISOString();
  if (body.done === false) patch.done_at = null;
  if (body.done_at !== undefined) patch.done_at = body.done_at;

  const { data, error } = await auth.supabase
    .from("agent_tasks")
    .update(patch)
    .eq("id", id)
    .eq("agent_id", auth.user.id)
    .select("*")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to update the task." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Task not found." }, { status: 404 });
  return NextResponse.json({ task: data });
}

export async function DELETE(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(request.url);
  const body = await request.json().catch(() => ({}));
  const id = (typeof body.id === "string" && body.id) || url.searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "Task id is required." }, { status: 400 });

  const { data, error } = await auth.supabase
    .from("agent_tasks")
    .delete()
    .eq("id", id)
    .eq("agent_id", auth.user.id)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to delete the task." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Task not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
