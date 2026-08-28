import { cn } from "@/lib/cn";

export function PageContainer({ children, className }) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-screen-2xl flex-1 px-4 py-8 md:px-10 md:py-10",
        className
      )}
    >
      {children}
    </div>
  );
}
