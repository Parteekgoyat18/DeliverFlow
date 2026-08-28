"use client";

import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { LocationTracker } from "@/components/tracking/LocationTracker";
import { OrderAssistantWidget } from "@/components/ai/OrderAssistantWidget";
import { OpsAssistantWidget } from "@/components/ai/OpsAssistantWidget";
import { useAuth } from "@/context/AuthContext";

export function AppShell({ children }) {
  const pathname = usePathname();
  const { user } = useAuth();

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar />
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-hide">
          <AnimatePresence initial={false}>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex flex-col"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <LocationTracker />
      {user?.role === "CUSTOMER" && <OrderAssistantWidget />}
      {(user?.role === "BUSINESS_OWNER" || user?.role === "BUSINESS_MANAGER") && (
        <OpsAssistantWidget />
      )}
    </div>
  );
}
