"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useUI } from "@/context/UIContext";
import { useAuth } from "@/context/AuthContext";
import { ROLE_LABELS } from "@/lib/superAdmin";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { DecorativeLeaves } from "@/components/layout/DecorativeLeaves";
import {
  DashboardIcon,
  PackageIcon,
  ClipboardCheckIcon,
  UsersIcon,
  TruckIcon,
  MapPinIcon,
  CreditCardIcon,
  BarChartIcon,
  BellIcon,
  GearIcon,
  BuildingIcon,
  ActivityIcon,
  MessageAlertIcon,
  FileTextIcon,
  ListCheckIcon,
  ClockHistoryIcon,
  LeafIcon,
  ChevronLeftIcon,
  CloseIcon,
  DotsVerticalIcon,
  LogoutIcon,
  SparklesIcon,
} from "@/components/layout/icons";

const MANAGEMENT_ROLES = ["BUSINESS_OWNER", "BUSINESS_MANAGER"];
const DELIVERY_EXECUTIVE_ROLES = ["DELIVERY_EXECUTIVE"];
const CUSTOMER_ROLES = ["CUSTOMER"];
const SUPER_ADMIN_ROLES = ["SUPER_ADMIN"];

// Sections beyond Dashboard are wired once their Phase 1+ pages exist.
// `roles` restricts a link to the roles that can actually use it — without
// this, a logged-in delivery executive or customer would see links that
// 403 as soon as they're clicked. Order here is the visual order in the
// sidebar (grouped by role, closest-related items adjacent) — hrefs, roles
// and enabled flags are unchanged from the original nav, only the display
// order, icon and (for two items) the label text have been redesigned.
const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", enabled: true, icon: DashboardIcon },
  {
    label: "Businesses",
    href: "/super-admin/businesses",
    enabled: true,
    roles: SUPER_ADMIN_ROLES,
    icon: BuildingIcon,
  },
  {
    label: "Platform users",
    href: "/super-admin/users",
    enabled: true,
    roles: SUPER_ADMIN_ROLES,
    icon: UsersIcon,
  },
  {
    label: "Platform health",
    href: "/super-admin/health",
    enabled: true,
    roles: SUPER_ADMIN_ROLES,
    icon: ActivityIcon,
  },
  { label: "Orders", href: "/orders", enabled: true, roles: MANAGEMENT_ROLES, icon: PackageIcon },
  {
    label: "Assignments",
    href: "/assignments",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: ClipboardCheckIcon,
  },
  {
    label: "Customers",
    href: "/customers",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: UsersIcon,
  },
  {
    label: "Complaints",
    href: "/complaints",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: MessageAlertIcon,
  },
  {
    label: "Delivery Boys",
    href: "/delivery-staff",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: TruckIcon,
  },
  {
    label: "Tracking",
    href: "/live-tracking",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: MapPinIcon,
  },
  {
    label: "My Deliveries",
    href: "/my-deliveries",
    enabled: true,
    roles: DELIVERY_EXECUTIVE_ROLES,
    icon: ListCheckIcon,
  },
  {
    label: "Delivery History",
    href: "/my-deliveries/history",
    enabled: true,
    roles: DELIVERY_EXECUTIVE_ROLES,
    icon: ClockHistoryIcon,
  },
  { label: "Payments", href: "/payments", enabled: true, roles: MANAGEMENT_ROLES, icon: CreditCardIcon },
  {
    label: "Invoices",
    href: "/invoices",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: FileTextIcon,
  },
  {
    label: "My Invoices",
    href: "/my-invoices",
    enabled: true,
    roles: CUSTOMER_ROLES,
    icon: FileTextIcon,
  },
  {
    label: "Analytics",
    href: "/analytics",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: BarChartIcon,
  },
  {
    label: "Audit log",
    href: "/super-admin/audit-log",
    enabled: true,
    roles: SUPER_ADMIN_ROLES,
    icon: ClockHistoryIcon,
  },
  {
    label: "Audit Log",
    href: "/audit-log",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: ClockHistoryIcon,
  },
  {
    // Super Admin exists outside tenancy (no businessId — see
    // User.model.js) and has no per-business notifications of its own; the
    // platform audit log is its equivalent activity feed.
    label: "Notifications",
    href: "/notifications",
    enabled: true,
    roles: [...MANAGEMENT_ROLES, ...DELIVERY_EXECUTIVE_ROLES, ...CUSTOMER_ROLES],
    icon: BellIcon,
  },
  {
    label: "Settings",
    href: "/settings",
    enabled: true,
    roles: MANAGEMENT_ROLES,
    icon: GearIcon,
  },
];

function initialsOf(name) {
  return (name || "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function NavLink({ item, isActive, collapsed, onNavigate, pillLayoutId }) {
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "group relative flex min-h-[44px] items-center gap-3 rounded-md px-3.5 py-2.5 text-sm font-medium outline-none",
        "transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-white/40",
        collapsed && "justify-center px-2",
        isActive ? "text-forest" : "text-white/90 hover:text-white"
      )}
    >
      {isActive && (
        <motion.span
          layoutId={pillLayoutId}
          className="absolute inset-0 rounded-md bg-white"
          transition={{ type: "tween", duration: 0.22, ease: "easeOut" }}
        />
      )}
      {!isActive && (
        <span className="absolute inset-0 rounded-md bg-transparent transition-colors duration-150 group-hover:bg-white/8" />
      )}
      <Icon
        className={cn(
          "relative z-10 h-5 w-5 shrink-0",
          isActive ? "text-primary" : "text-white/75"
        )}
      />
      {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
    </Link>
  );
}

function NavList({ collapsed = false, onNavigate, pillLayoutId }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const items = NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(user?.role)
  );

  return (
    <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-4 scrollbar-hide">
      {items.map((item) =>
        item.enabled ? (
          <NavLink
            key={item.label}
            item={item}
            isActive={pathname.startsWith(item.href)}
            collapsed={collapsed}
            onNavigate={onNavigate}
            pillLayoutId={pillLayoutId}
          />
        ) : (
          <div
            key={item.label}
            className={cn(
              "flex items-center justify-between rounded-md px-3.5 py-2.5 text-sm font-medium text-white/40",
              collapsed && "justify-center px-2"
            )}
          >
            {!collapsed && item.label}
            {!collapsed && <Badge variant="neutral">Soon</Badge>}
          </div>
        )
      )}
    </nav>
  );
}

function ProfileCard({ collapsed }) {
  const { user, business, logout } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsMenuOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") setIsMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  if (!user) return null;

  const subtitle = business?.name || ROLE_LABELS[user.role] || "";

  return (
    <div className={cn("relative px-3 py-3", collapsed && "px-2")} ref={containerRef}>
      <div
        className={cn(
          "flex items-center gap-2.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-2.5",
          collapsed && "justify-center px-1.5"
        )}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white">
          {initialsOf(user.name) || "?"}
        </div>
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white/90">{user.name}</p>
              <p className="truncate text-xs text-white/50">{subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setIsMenuOpen((open) => !open)}
              aria-label="Account menu"
              aria-haspopup="true"
              aria-expanded={isMenuOpen}
              className="shrink-0 rounded-md p-1 text-white/50 transition-colors duration-150 hover:bg-white/10 hover:text-white"
            >
              <DotsVerticalIcon className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      <AnimatePresence>
        {isMenuOpen && !collapsed && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.96, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute inset-x-3 bottom-full z-10 mb-2 origin-bottom rounded-md border border-border bg-card p-1.5 shadow-md"
          >
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-muted transition-colors duration-150 hover:bg-accent/60 hover:text-primary"
            >
              <LogoutIcon className="h-4 w-4" />
              Log out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Logo({ collapsed }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2 overflow-hidden">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/10 text-white">
        <LeafIcon className="h-[18px] w-[18px]" />
      </span>
      {!collapsed && (
        <span className="truncate text-[15px] font-semibold tracking-tight text-white">
          DeliverFlow
        </span>
      )}
    </Link>
  );
}

function AiAssistantButton({ isOpen, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isOpen ? "Close AI assistant" : "Open AI assistant"}
      title="AI assistant"
      className="shrink-0 rounded-md p-1.5 text-white/70 transition-colors duration-150 hover:bg-white/10 hover:text-white"
    >
      {isOpen ? (
        <CloseIcon className="h-[18px] w-[18px]" />
      ) : (
        <SparklesIcon className="h-[18px] w-[18px]" />
      )}
    </button>
  );
}

export function Sidebar() {
  const {
    isMobileNavOpen,
    closeMobileNav,
    isSidebarCollapsed,
    toggleSidebarCollapsed,
    isAiAssistantOpen,
    toggleAiAssistant,
  } = useUI();
  const { user } = useAuth();
  const isCustomer = user?.role === "CUSTOMER";
  const canUseAiAssistant =
    isCustomer || user?.role === "BUSINESS_OWNER" || user?.role === "BUSINESS_MANAGER";

  return (
    <>
      <aside
        className={cn(
          "relative hidden shrink-0 flex-col overflow-hidden bg-gradient-to-b from-forest to-forest-light shadow-[0_1px_2px_0_rgb(22_74_47_/_0.08)]",
          "transition-[width] duration-200 ease-in-out md:flex",
          isSidebarCollapsed ? "md:w-[76px]" : "md:w-[224px]",
          "lg:w-[224px]"
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center px-4",
            isSidebarCollapsed ? "justify-center px-2" : "justify-between"
          )}
        >
          <Logo collapsed={isSidebarCollapsed} />
          {!isSidebarCollapsed && canUseAiAssistant && (
            <AiAssistantButton isOpen={isAiAssistantOpen} onClick={toggleAiAssistant} />
          )}
        </div>

        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label={isSidebarCollapsed ? "Expand navigation" : "Collapse navigation"}
          className="hidden shrink-0 items-center justify-center gap-1.5 border-y border-white/10 py-2 text-xs font-medium text-white/60 transition-colors duration-150 hover:bg-white/8 hover:text-white md:flex lg:hidden"
        >
          <motion.span
            animate={{ rotate: isSidebarCollapsed ? 180 : 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="flex"
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </motion.span>
          {!isSidebarCollapsed && "Collapse"}
        </button>

        <NavList collapsed={isSidebarCollapsed} pillLayoutId="sidebar-active-pill-desktop" />
        <ProfileCard collapsed={isSidebarCollapsed} />

        {!isSidebarCollapsed && (
          <DecorativeLeaves className="absolute -bottom-6 -right-10 h-40 w-40 text-white opacity-[0.08]" />
        )}
      </aside>

      <AnimatePresence>
        {isMobileNavOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <motion.div
              className="absolute inset-0 bg-forest/40 backdrop-blur-[1px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={closeMobileNav}
            />
            <motion.aside
              className="relative flex h-full w-72 flex-col overflow-hidden bg-gradient-to-b from-forest to-forest-light shadow-lg"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: 0.25, ease: "easeOut" }}
            >
              <div className="flex h-16 shrink-0 items-center justify-between px-4">
                <Logo collapsed={false} />
                <div className="flex items-center gap-1">
                  {canUseAiAssistant && (
                    <AiAssistantButton
                      isOpen={isAiAssistantOpen}
                      onClick={() => {
                        closeMobileNav();
                        toggleAiAssistant();
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={closeMobileNav}
                    aria-label="Close navigation"
                    className="rounded-md p-1.5 text-white/60 transition-colors duration-150 hover:bg-white/10 hover:text-white"
                  >
                    <CloseIcon className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <NavList onNavigate={closeMobileNav} pillLayoutId="sidebar-active-pill-mobile" />
              <ProfileCard collapsed={false} />
              <DecorativeLeaves className="absolute -bottom-6 -right-10 h-40 w-40 text-white opacity-[0.08]" />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
