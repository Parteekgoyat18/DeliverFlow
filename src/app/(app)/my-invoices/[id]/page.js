import { InvoiceDetail } from "@/components/invoices/InvoiceDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return (
    <InvoiceDetail
      invoiceId={id}
      apiBasePath="/customers/me/invoices"
      backHref="/my-invoices"
      backLabel="Back to my invoices"
      showCustomer={false}
    />
  );
}
