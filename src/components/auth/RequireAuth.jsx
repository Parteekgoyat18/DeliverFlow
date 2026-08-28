"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";

/**
 * Client-side gate for the protected app shell. `proxy.js` already does an
 * optimistic redirect before this ever mounts, but this covers client-side
 * navigations and the case where the token expires while the tab is open.
 */
export function RequireAuth({ children, roles }) {
  const { status, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, router, pathname]);

  if (status === "loading" || status === "unauthenticated") {
    return <Loading fullPage label="Checking your session…" />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <ErrorState
          title="Access denied"
          description="You don't have permission to view this page."
        />
      </div>
    );
  }

  return children;
}
