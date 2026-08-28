import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";

export function ErrorState({
  title = "Something went wrong",
  description = "Please try again. If the problem keeps happening, contact support.",
  onRetry,
  className,
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border",
        "border-danger/20 bg-danger-bg px-6 py-16 text-center",
        className
      )}
    >
      <p className="text-sm font-medium text-danger">{title}</p>
      {description && <p className="max-w-sm text-sm text-danger/80">{description}</p>}
      {onRetry && (
        <div className="mt-3">
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
