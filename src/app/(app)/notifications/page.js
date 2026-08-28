import { Suspense } from "react";
import { NotificationsPage } from "@/components/notifications/NotificationsPage";
import { Loading } from "@/components/ui/Loading";

export default function Page() {
  return (
    <Suspense fallback={<Loading label="Loading notifications…" />}>
      <NotificationsPage />
    </Suspense>
  );
}
