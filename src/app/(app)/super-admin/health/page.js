import { RequireAuth } from "@/components/auth/RequireAuth";
import { PlatformHealthPage } from "@/components/superAdmin/PlatformHealthPage";

export default function Page() {
  return (
    <RequireAuth roles={["SUPER_ADMIN"]}>
      <PlatformHealthPage />
    </RequireAuth>
  );
}
