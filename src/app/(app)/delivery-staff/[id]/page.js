import { DeliveryStaffDetail } from "@/components/deliveryStaff/DeliveryStaffDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return <DeliveryStaffDetail staffId={id} />;
}
