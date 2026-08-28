import { CustomerDetail } from "@/components/customers/CustomerDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return <CustomerDetail customerId={id} />;
}
