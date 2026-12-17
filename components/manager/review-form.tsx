"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScorePipsInput } from "@/components/score-pips-input";
import { submitReview } from "@/app/manager/actions";
import { monthLabel } from "@/lib/period";
import { providerDisplayName } from "@/lib/provider-label";
import { DIMENSIONS, type DimensionKey, type ScoreSet } from "@/lib/types";
import { COMMENT_MAX_LENGTH } from "@/lib/validation/review";

interface DraftResponse {
  comment?: string;
  provider?: string;
  error?: string;
}

export interface ReviewFormProps {
  employeeId: string;
  employeeName: string;
  /** YYYY-MM */
  period: string;
  /** Existing review scores when editing, null for a new review. */
  initialScores: ScoreSet | null;
  existingComment: string;
}

type ScoreState = Record<DimensionKey, number | null>;

const EMPTY_SCORES: ScoreState = {
  outputQuality: null,
  attendance: null,
  teamwork: null,
};

/** Scores, comment, AI draft and submit for one monthly review. */
export function ReviewForm({
  employeeId,
  employeeName,
  period,
  initialScores,
  existingComment,
}: ReviewFormProps) {
  const router = useRouter();
  const editing = initialScores !== null;

  const [scores, setScores] = useState<ScoreState>(
    initialScores
      ? {
          outputQuality: initialScores.outputQuality,
          attendance: initialScores.attendance,
          teamwork: initialScores.teamwork,
        }
      : EMPTY_SCORES,
  );
  const [comment, setComment] = useState(existingComment);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [draftProvider, setDraftProvider] = useState<string | null>(null);
  const [hasDrafted, setHasDrafted] = useState(false);
  /** Scores the current draft was generated from, so we can flag drift. */
  const [draftScores, setDraftScores] = useState<ScoreSet | null>(null);

  const allScoresSet = DIMENSIONS.every(
    (dimension) => scores[dimension.key] !== null,
  );

  function setScore(key: DimensionKey, value: number) {
    setScores((previous) => ({ ...previous, [key]: value }));
    setFieldErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }

  function clearError(key: string) {
    setFieldErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }

  async function draftWithAI() {
    if (drafting || submitting) return;
    const outputQuality = scores.outputQuality;
    const attendance = scores.attendance;
    const teamwork = scores.teamwork;
    if (
      outputQuality === null ||
      attendance === null ||
      teamwork === null
    ) {
      return;
    }

    if (
      comment.trim().length > 0 &&
      !window.confirm(
        "Replace the current comment with an AI draft? The draft is a starting point - you can edit it before submitting.",
      )
    ) {
      return;
    }

    setDrafting(true);
    try {
      const response = await fetch("/api/ai/draft-comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          period,
          outputQuality,
          attendance,
          teamwork,
          // Bypass the cached draft only when redrafting.
          ...(hasDrafted ? { force: true } : {}),
        }),
      });
      const data = (await response
        .json()
        .catch(() => null)) as DraftResponse | null;
      if (!response.ok || !data?.comment) {
        throw new Error(data?.error ?? "Could not draft a comment.");
      }
      setComment(data.comment);
      setDraftProvider(data.provider ?? null);
      setHasDrafted(true);
      setDraftScores({ outputQuality, attendance, teamwork });
      clearError("comment");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not draft a comment. Try again.",
      );
    } finally {
      setDrafting(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const errors: Record<string, string> = {};
    for (const dimension of DIMENSIONS) {
      if (scores[dimension.key] === null) {
        errors[dimension.key] = "Choose a score from 1 to 5.";
      }
    }
    if (comment.trim().length === 0) {
      errors.comment = "Write a short comment before submitting.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      toast.error("Please fix the highlighted fields");
      return;
    }

    const outputQuality = scores.outputQuality;
    const attendance = scores.attendance;
    const teamwork = scores.teamwork;
    if (
      outputQuality === null ||
      attendance === null ||
      teamwork === null
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitReview({
        employeeId,
        period,
        outputQuality,
        attendance,
        teamwork,
        comment,
      });
      if (result.ok) {
        toast.success("Review saved");
        router.push(`/manager/employees/${employeeId}`);
      } else {
        setFieldErrors(result.errors);
        toast.error("Please fix the highlighted fields");
      }
    } catch {
      toast.error("Could not save the review. Check your connection.");
    } finally {
      setSubmitting(false);
    }
  }

  const draftStale =
    draftScores !== null &&
    (draftScores.outputQuality !== scores.outputQuality ||
      draftScores.attendance !== scores.attendance ||
      draftScores.teamwork !== scores.teamwork);

  const draftNote = draftStale
    ? "Scores changed since this draft - draft again to refresh it."
    : draftProvider
      ? draftProvider === "computed"
        ? "Computed draft (AI unavailable) - edit before submitting"
        : `AI draft via ${providerDisplayName(draftProvider)} - edit before submitting`
      : null;

  const pending = submitting || drafting;

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <h2 className="sr-only">
        Review for {employeeName}, {monthLabel(period)}
      </h2>

      {DIMENSIONS.map((dimension) => (
        <fieldset
          key={dimension.key}
          className="rounded-lg border border-border bg-card p-4 sm:p-5"
        >
          <legend className="px-1 font-display text-lg">
            {dimension.label}
          </legend>
          <p className="mt-1 text-xs text-muted-foreground">
            {dimension.description}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <ScorePipsInput
              name={dimension.key}
              value={scores[dimension.key]}
              onChange={(value) => setScore(dimension.key, value)}
              disabled={pending}
            />
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span>{dimension.low}</span>
              <span aria-hidden="true" className="h-px w-6 bg-border" />
              <span>{dimension.high}</span>
            </div>
          </div>
          {fieldErrors[dimension.key] ? (
            <p className="mt-2 text-xs text-destructive">
              {fieldErrors[dimension.key]}
            </p>
          ) : null}
        </fieldset>
      ))}

      <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <Label htmlFor="comment" className="font-display text-lg font-normal">
            Comment
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {comment.length}/{COMMENT_MAX_LENGTH}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Shared with the employee exactly as written.
        </p>
        <Textarea
          id="comment"
          name="comment"
          value={comment}
          onChange={(event) => {
            setComment(event.target.value);
            clearError("comment");
          }}
          maxLength={COMMENT_MAX_LENGTH}
          rows={6}
          disabled={submitting}
          aria-invalid={fieldErrors.comment ? true : undefined}
          placeholder="What went well this month, and what should change next month?"
          className="mt-3"
        />
        {fieldErrors.comment ? (
          <p className="mt-2 text-xs text-destructive">
            {fieldErrors.comment}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={draftWithAI}
            disabled={!allScoresSet || pending}
            title={
              allScoresSet
                ? undefined
                : "Choose all three scores before drafting"
            }
          >
            {drafting ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles aria-hidden="true" />
            )}
            {drafting ? "Drafting…" : "Draft with AI"}
          </Button>
          {draftNote ? (
            <p className="text-xs text-muted-foreground">{draftNote}</p>
          ) : null}
        </div>
      </div>

      {fieldErrors.period ? (
        <p className="text-xs text-destructive">{fieldErrors.period}</p>
      ) : null}
      {fieldErrors._form ? (
        <p className="text-xs text-destructive">{fieldErrors._form}</p>
      ) : null}

      <div className="grid gap-3">
        {editing ? (
          <p className="text-xs text-muted-foreground">
            {`You're editing the review for ${monthLabel(period)}. Saving updates it.`}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          {editing ? (
            <Button asChild variant="outline">
              <Link href={`/manager/employees/${employeeId}`}>Cancel</Link>
            </Button>
          ) : null}
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {submitting ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : null}
            {submitting
              ? "Saving…"
              : editing
                ? "Save changes"
                : "Submit review"}
          </Button>
        </div>
      </div>
    </form>
  );
}
