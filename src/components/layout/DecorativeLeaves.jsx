import { cn } from "@/lib/cn";

// Purely decorative botanical accent — a stem with a handful of leaf shapes.
// Renders in `currentColor`, so callers control color/opacity via className
// (e.g. "text-primary opacity-10"). Always aria-hidden + pointer-events-none:
// it must never intercept clicks or be read by a screen reader.
export function DecorativeLeaves({ className }) {
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      aria-hidden="true"
      className={cn("pointer-events-none select-none", className)}
    >
      <path
        d="M20 220C70 200 110 160 130 100C145 56 170 30 220 18"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M126 108c6-22 26-34 48-32-10 20-28 32-48 32Z"
        fill="currentColor"
      />
      <path
        d="M104 148c2-23 19-39 41-41-6 22-20 38-41 41Z"
        fill="currentColor"
      />
      <path
        d="M78 184c0-23 15-41 36-46-3 23-15 41-36 46Z"
        fill="currentColor"
      />
      <path
        d="M150 62c3-18 18-29 36-28-8 17-20 27-36 28Z"
        fill="currentColor"
      />
      <path
        d="M52 208c3-19 17-31 35-31-6 19-18 30-35 31Z"
        fill="currentColor"
      />
    </svg>
  );
}
