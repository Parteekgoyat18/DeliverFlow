import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { getMyInvoice, renderInvoiceHtml } from "@/server/services/invoice.service";

export const GET = withRole(ROLES.CUSTOMER)(async (request, context) => {
  const { id } = await context.params;
  const invoice = await getMyInvoice(context.user, id);
  const html = renderInvoiceHtml(invoice);

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.html"`,
    },
  });
});
