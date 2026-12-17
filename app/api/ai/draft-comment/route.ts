import { isManagerSession } from "@/lib/session";
import { getCommentDraft } from "@/lib/ai/comment-draft";
import { NotFoundError } from "@/lib/errors";
import { validateDraftInput } from "@/lib/validation/review";

export async function POST(request: Request): Promise<Response> {
  if (!(await isManagerSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const validated = validateDraftInput(body);
  if (!validated.ok) {
    return Response.json(
      { error: "Invalid input", errors: validated.errors },
      { status: 400 },
    );
  }

  try {
    const result = await getCommentDraft(validated.data);
    // The client consumes the domain shape, not the engine envelope.
    const { value, ...provenance } = result;
    return Response.json({ ...provenance, comment: value.comment });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    const status = error instanceof NotFoundError ? 404 : 500;
    return Response.json({ error: message }, { status });
  }
}
