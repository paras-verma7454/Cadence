import { z } from "zod";
import { getUserById } from "@/lib/db/queries";
import { clearSessionCookie, setSessionCookie } from "@/lib/session";

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const userId =
    body && typeof body === "object" && typeof (body as { userId?: unknown }).userId === "string"
      ? (body as { userId: string }).userId
      : null;
  if (!userId) {
    return Response.json({ error: "userId is required." }, { status: 400 });
  }
  if (!z.uuid().safeParse(userId).success) {
    return Response.json(
      { error: "userId must be a valid uuid." },
      { status: 400 },
    );
  }

  const user = await getUserById(userId);
  if (!user) {
    return Response.json({ error: "Unknown user." }, { status: 404 });
  }

  await setSessionCookie({ id: user.id, role: user.role });
  return Response.json({
    ok: true,
    redirect: user.role === "manager" ? "/manager" : "/me",
  });
}

export async function DELETE(): Promise<Response> {
  await clearSessionCookie();
  return Response.json({ ok: true });
}
