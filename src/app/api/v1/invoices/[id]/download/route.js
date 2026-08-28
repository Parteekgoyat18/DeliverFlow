import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { getInvoice, renderInvoiceHtml } from "@/server/services/invoice.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const invoice = await getInvoice(context.user, id);
  const html = renderInvoiceHtml(invoice);

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.html"`,
    },
  });
});
