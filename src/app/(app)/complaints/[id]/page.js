import { ComplaintDetail } from "@/components/complaints/ComplaintDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return <ComplaintDetail complaintId={id} />;
}
