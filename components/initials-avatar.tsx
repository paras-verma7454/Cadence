import { cn } from "cn";

const TONES = [
  "bg-[#efe9df] text-[#6b5a45]",
  "bg-[#e6ece6] text-[#4e6152]",
  "bg-[#e9e6f0] text-[#575070]",
  "bg-[#f2e7e0] text-[#6f4f3d]",
  "bg-[#e4ebeb] text-[#456066]",
] as const;

const SIZES = {
  sm: "size-7 text-[10px]",
  md: "size-9 text-xs",
  lg: "size-11 text-sm",
} as const;

export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0];
  if (parts.length === 1) return first.slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1];
  return `${first[0]}${last[0]}`.toUpperCase();
}

/** Stable hash so the same person always gets the same muted tone. */
function toneFor(name: string): string {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return TONES[hash % TONES.length];
}

export interface InitialsAvatarProps {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/** Initials avatar on a deterministic muted background. Decorative. */
export function InitialsAvatar({
  name,
  size = "md",
  className,
}: InitialsAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium tracking-wide",
        SIZES[size],
        toneFor(name),
        className,
      )}
    >
      {initialsFromName(name)}
    </span>
  );
}
