import { OrderDetail } from "@/components/orders/OrderDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return <OrderDetail orderId={id} />;
}
