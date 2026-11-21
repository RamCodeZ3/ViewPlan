import { Alert, StatusBadge } from "@/shared/ui";

import { generationCopy } from "../copy";

const copy = generationCopy.review;

export function MethodInfo({
  method,
  fallbackReason,
  quality,
}: {
  method?: string | null;
  fallbackReason?: string | null;
  quality?: Record<string, unknown> | null;
}) {
  const label = method === "metric" || method === "ai_estimate" ? copy.method[method] : null;
  const reason =
    fallbackReason && fallbackReason in copy.reasons
      ? copy.reasons[fallbackReason as keyof typeof copy.reasons]
      : null;
  const notes: string[] = [];
  const scaleNeedsReview = quality?.rescaled === true || fallbackReason === "scale_mismatch";
  if (quality?.rescaled === true) notes.push(copy.rescaled);
  if (scaleNeedsReview && typeof quality?.scaleError === "number")
    notes.push(copy.scaleError(quality.scaleError));
  if (typeof quality?.labelWarning === "string" && quality.labelWarning)
    notes.push(quality.labelWarning);
  return (
    <>
      {(label || reason) && (
        <div className="flex flex-col items-start gap-1">
          {label && <StatusBadge tone={method === "metric" ? "info" : "progress"} label={label} />}
          {reason && <p className="m-0 text-xs text-text-muted">{reason}</p>}
        </div>
      )}
      {notes.length > 0 && (
        <Alert tone="warn" title={copy.qualityTitle}>
          {notes.map((note) => (
            <p className="m-0" key={note}>
              {note}
            </p>
          ))}
        </Alert>
      )}
    </>
  );
}
