import { RequireAuth } from "@/components/auth/RequireAuth";
import { UserDetail } from "@/components/superAdmin/UserDetail";

export default async function Page({ params }) {
  const { id } = await params;
  return (
    <RequireAuth roles={["SUPER_ADMIN"]}>
      <UserDetail userId={id} />
    </RequireAuth>
  );
}
