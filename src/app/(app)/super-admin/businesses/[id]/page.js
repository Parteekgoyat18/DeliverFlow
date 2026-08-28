import { RequireAuth } from "@/components/auth/RequireAuth";
import { BusinessDetail } from "@/components/superAdmin/BusinessDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return (
    <RequireAuth roles={["SUPER_ADMIN"]}>
      <BusinessDetail businessId={id} />
    </RequireAuth>
  );
}
