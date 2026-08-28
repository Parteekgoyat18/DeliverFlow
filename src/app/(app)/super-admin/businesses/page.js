import { RequireAuth } from "@/components/auth/RequireAuth";
import { BusinessesPage } from "@/components/superAdmin/BusinessesPage";

export default function Page() {
  return (
    <RequireAuth roles={["SUPER_ADMIN"]}>
      <BusinessesPage />
    </RequireAuth>
  );
}
