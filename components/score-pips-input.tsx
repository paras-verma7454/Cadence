"use client";

import { useRef, type KeyboardEvent } from "react";
import { cn } from "cn";
import { MARKS } from "@/components/score-pips";

export interface ScorePipsInputProps {
  /** Field name for the hidden input submitted with the form. */
  name: string;
  /** Current score (1-5); null or 0 means nothing chosen yet. */
  value: number | null;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
}

function humanizeName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .toLowerCase();
}

/**
 * Accessible 1-5 picker: a radiogroup of five radio buttons with a roving
 * tabindex and arrow-key support (native radio-group behaviour).
 */
export function ScorePipsInput({
  name,
  value,
  onChange,
  disabled = false,
  className,
}: ScorePipsInputProps) {
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const selected =
    value !== null && value >= 1 && value <= 5 ? Math.round(value) : null;
  const tabbable = selected ?? 1;

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    score: number,
  ) {
    let next: number | null = null;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = score === 5 ? 1 : score + 1;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = score === 1 ? 5 : score - 1;
        break;
      case "Home":
        next = 1;
        break;
      case "End":
        next = 5;
        break;
    }
    if (next === null) return;
    event.preventDefault();
    onChange(next);
    buttonsRef.current[next - 1]?.focus();
  }

  return (
    <div className={cn("inline-flex flex-col gap-2", className)}>
      <div
        role="radiogroup"
        aria-label={humanizeName(name)}
        aria-disabled={disabled || undefined}
        className="inline-flex items-center gap-1"
      >
        {MARKS.map((score) => {
          const checked = selected === score;
          return (
            <button
              key={score}
              ref={(element) => {
                buttonsRef.current[score - 1] = element;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${score} of 5`}
              tabIndex={score === tabbable ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(score)}
              onKeyDown={(event) => handleKeyDown(event, score)}
              className={cn(
                "flex size-8 items-center justify-center rounded-[2px] border text-xs font-medium tabular-nums transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                checked
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-transparent text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                disabled && "cursor-not-allowed opacity-50",
              )}
            >
              {score}
            </button>
          );
        })}
      </div>
      <input type="hidden" name={name} value={selected ?? ""} />
    </div>
  );
}
