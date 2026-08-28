import { Suspense } from "react";
import { InvoicesPage } from "@/components/invoices/InvoicesPage";
import { OrderListSkeleton } from "@/components/orders/OrderListSkeleton";

export default function Page() {
  return (
    <Suspense fallback={<OrderListSkeleton />}>
      <InvoicesPage />
    </Suspense>
  );
}
