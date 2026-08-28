import { RequireAuth } from "@/components/auth/RequireAuth";
import { UsersPage } from "@/components/superAdmin/UsersPage";

export default function Page() {
  return (
    <RequireAuth roles={["SUPER_ADMIN"]}>
      <UsersPage />
    </RequireAuth>
  );
}
