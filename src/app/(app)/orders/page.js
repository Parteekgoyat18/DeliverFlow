import { Suspense } from "react";
import { OrdersPage } from "@/components/orders/OrdersPage";
import { OrderListSkeleton } from "@/components/orders/OrderListSkeleton";

export default function Page() {
  return (
    <Suspense fallback={<OrderListSkeleton />}>
      <OrdersPage />
    </Suspense>
  );
}
