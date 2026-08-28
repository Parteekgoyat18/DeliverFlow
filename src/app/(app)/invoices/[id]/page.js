import { InvoiceDetail } from "@/components/invoices/InvoiceDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return (
    <InvoiceDetail
      invoiceId={id}
      apiBasePath="/invoices"
      backHref="/invoices"
      backLabel="Back to invoices"
      showCustomer
    />
  );
}
