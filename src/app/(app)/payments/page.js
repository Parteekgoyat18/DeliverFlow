import { Suspense } from "react";
import { PaymentsPage } from "@/components/payments/PaymentsPage";
import { OrderListSkeleton } from "@/components/orders/OrderListSkeleton";

export default function Page() {
  return (
    <Suspense fallback={<OrderListSkeleton />}>
      <PaymentsPage />
    </Suspense>
  );
}
