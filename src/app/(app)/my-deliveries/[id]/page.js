import { DeliveryExecutionDetail } from "@/components/myDeliveries/DeliveryExecutionDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return <DeliveryExecutionDetail orderId={id} />;
}
