import { Suspense } from "react";
import { DeliveryStaffPage } from "@/components/deliveryStaff/DeliveryStaffPage";
import { DeliveryStaffListSkeleton } from "@/components/deliveryStaff/DeliveryStaffListSkeleton";

export default function Page() {
  return (
    <Suspense fallback={<DeliveryStaffListSkeleton />}>
      <DeliveryStaffPage />
    </Suspense>
  );
}
