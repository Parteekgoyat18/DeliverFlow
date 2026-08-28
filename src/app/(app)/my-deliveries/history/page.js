import { DeliveryListPage } from "@/components/myDeliveries/DeliveryListPage";

export default function Page() {
  return (
    <DeliveryListPage
      scope="HISTORY"
      title="Delivery history"
      description="Orders you've delivered, attempted, or that were cancelled."
      emptyTitle="No delivery history yet"
      emptyDescription="Completed and cancelled deliveries will show up here."
    />
  );
}
