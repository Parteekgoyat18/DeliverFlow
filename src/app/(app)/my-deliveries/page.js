import { DeliveryListPage } from "@/components/myDeliveries/DeliveryListPage";

export default function Page() {
  return (
    <DeliveryListPage
      scope="ACTIVE"
      title="My deliveries"
      description="Orders assigned to you that are still in progress."
      emptyTitle="No deliveries assigned yet"
      emptyDescription="Orders assigned to you will appear here as soon as a manager assigns them."
    />
  );
}
