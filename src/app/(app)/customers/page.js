import { Suspense } from "react";
import { CustomersPage } from "@/components/customers/CustomersPage";
import { CustomerListSkeleton } from "@/components/customers/CustomerListSkeleton";

export default function Page() {
  return (
    <Suspense fallback={<CustomerListSkeleton />}>
      <CustomersPage />
    </Suspense>
  );
}
