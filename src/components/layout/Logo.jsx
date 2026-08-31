import Link from "next/link";
import { cn } from "@/lib/cn";
import { LeafIcon } from "@/components/layout/icons";

// Shared brand mark: leaf badge + "DeliverFlow" wordmark. `variant="inverted"`
// is for dark surfaces (the forest-green sidebar); the default "brand" variant
// is for light surfaces (landing header, auth pages).
export function Logo({
  collapsed = false,
  variant = "brand",
  href = "/dashboard",
  className,
}) {
  const inverted = variant === "inverted";

  return (
    <Link href={href} className={cn("flex items-center gap-2 overflow-hidden", className)}>
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
          inverted ? "bg-white/10 text-white" : "bg-primary text-primary-foreground"
        )}
      >
        <LeafIcon className="h-[18px] w-[18px]" />
      </span>
      {!collapsed && (
        <span
          className={cn(
            "truncate text-[15px] font-semibold tracking-tight",
            inverted ? "text-white" : "text-foreground"
          )}
        >
          DeliverFlow
        </span>
      )}
    </Link>
  );
}
