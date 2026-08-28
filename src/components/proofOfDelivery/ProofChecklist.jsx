import { Badge } from "@/components/ui/Badge";
import { formatDateTime } from "@/lib/format";

function CheckIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 12 5 5 9-9" />
    </svg>
  );
}

function buildItems(proof) {
  return [
    {
      label: "OTP verified",
      done: Boolean(proof?.otpVerifiedAt),
      at: proof?.otpVerifiedAt,
    },
    {
      label: "Signature captured",
      done: Boolean(proof?.signatureCapturedAt),
      at: proof?.signatureCapturedAt,
    },
    {
      label: "Photo captured",
      done: Boolean(proof?.photoCapturedAt),
      at: proof?.photoCapturedAt,
    },
    { label: "GPS recorded", done: Boolean(proof?.gps), at: proof?.gps?.capturedAt },
  ];
}

/**
 * "OTP verified ✓ / Signature captured ✓ / Photo captured ✓ / GPS
 * recorded ✓" — this feature's explicit proof-summary requirement.
 * Presentational only, reused by both the in-progress executive view
 * (compact) and the manager's completed-order card (default).
 */
export function ProofChecklist({ proofOfDelivery, compact = false }) {
  const items = buildItems(proofOfDelivery);

  if (compact) {
    return (
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-2 text-sm">
            <span
              className={
                item.done
                  ? "flex h-5 w-5 items-center justify-center rounded-full bg-success-bg text-success"
                  : "flex h-5 w-5 items-center justify-center rounded-full bg-accent text-muted"
              }
            >
              {item.done && <CheckIcon />}
            </span>
            <span
              className={
                item.done
                  ? "text-foreground"
                  : "text-muted"
              }
            >
              {item.label}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <dl className="grid grid-cols-2 gap-3 text-sm">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="flex items-center gap-1.5 text-muted">
            {item.label}
            <Badge variant={item.done ? "success" : "neutral"}>
              {item.done ? "✓" : "Pending"}
            </Badge>
          </dt>
          <dd className="mt-0.5 text-foreground">
            {item.at ? formatDateTime(item.at) : "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
