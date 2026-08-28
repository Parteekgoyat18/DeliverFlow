import { cn } from "@/lib/cn";

export function Card({ children, className }) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card shadow-sm transition-shadow duration-200 hover:shadow-md",
        className
      )}
    >
      {children}
    </div>
  );
}
