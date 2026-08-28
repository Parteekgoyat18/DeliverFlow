import { cn } from "@/lib/cn";

const SIZE_CLASSES = {
  sm: "h-4 w-4",
  md: "h-6 w-6",
  lg: "h-10 w-10",
};

function Spinner({ size = "md", className }) {
  return (
    <svg
      className={cn("animate-spin text-muted", SIZE_CLASSES[size], className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z"
      />
    </svg>
  );
}

export function Loading({ label = "Loading…", fullPage = false, size = "md" }) {
  const content = (
    <div className="flex flex-col items-center justify-center gap-3">
      <Spinner size={size} />
      {label && <p className="text-sm text-muted">{label}</p>}
    </div>
  );

  if (fullPage) {
    return (
      <div className="flex flex-1 items-center justify-center py-24" role="status">
        {content}
      </div>
    );
  }

  return (
    <div role="status" className="py-8">
      {content}
    </div>
  );
}
