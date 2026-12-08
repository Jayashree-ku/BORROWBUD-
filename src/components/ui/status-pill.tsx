import { cn } from "@/lib/utils";

type Tone = "lime" | "amber" | "danger" | "sky" | "neutral";

const TONE_MAP: Record<Tone, string> = {
  lime: "border-[#B9F12F]/40 bg-[#B9F12F]/12 text-[#D5FF6E]",
  amber: "border-amber-400/40 bg-amber-400/12 text-amber-200",
  danger: "border-red-400/40 bg-red-500/14 text-red-200",
  sky: "border-sky-400/40 bg-sky-400/12 text-sky-200",
  neutral: "border-white/20 bg-white/8 text-[#F2F0E9]/85",
};

const STATUS_TONE: Record<string, Tone> = {
  available: "lime",
  active: "lime",
  completed: "lime",
  verified: "lime",
  accepted: "sky",
  on_loan: "sky",
  return_pending: "amber",
  reserved: "amber",
  pending: "amber",
  under_review: "amber",
  open: "sky",
  overdue: "danger",
  disputed: "danger",
  suspended: "danger",
  rejected: "danger",
  removed: "neutral",
  cancelled: "neutral",
  dismissed: "neutral",
  donated: "lime",
  exchanged: "sky",
  resolved: "lime",
  lend: "lime",
  borrow: "sky",
  exchange: "amber",
  donate: "lime",
};

export function StatusPill({
  status,
  label,
  tone,
  className,
}: {
  status: string;
  label?: string;
  tone?: Tone;
  className?: string;
}) {
  const normalized = status.toLowerCase();
  const resolvedTone = tone ?? STATUS_TONE[normalized] ?? "neutral";
  const text = label ?? normalized.replace(/_/g, " ");

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize tracking-wide",
        TONE_MAP[resolvedTone],
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {text}
    </span>
  );
}
