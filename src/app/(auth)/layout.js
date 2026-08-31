import { Logo } from "@/components/layout/Logo";

export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4">
      <Logo href="/" />
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
