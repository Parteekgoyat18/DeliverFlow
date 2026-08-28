"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useUI } from "@/context/UIContext";
import { useAuth } from "@/context/AuthContext";
import { ROLE_LABELS } from "@/lib/superAdmin";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { cn } from "@/lib/cn";
import {
  MenuIcon,
  CalendarIcon,
  ChevronDownIcon,
  LogoutIcon,
} from "@/components/layout/icons";

function getGreeting(hour) {
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function firstNameOf(name) {
  return name?.split(" ")[0] || "there";
}

function toInputValue(date) {
  return date.toISOString().slice(0, 10);
}

function initialsOf(name) {
  return (name || "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function Greeting() {
  const { user } = useAuth();
  const hour = new Date().getHours();

  return (
    <div className="min-w-0">
      <h1 className="truncate text-xl font-semibold tracking-tight text-foreground sm:text-[28px]">
        {getGreeting(hour)}, {firstNameOf(user?.name)}! 🌿
      </h1>
      <p className="mt-0.5 hidden text-[15px] text-muted sm:block">
        Here&apos;s what&apos;s happening with your deliveries today.
      </p>
    </div>
  );
}

function DateSelector() {
  const [value, setValue] = useState(() => toInputValue(new Date()));

  return (
    <label className="relative hidden items-center sm:flex">
      <CalendarIcon className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
      <input
        type="date"
        value={value}
        onChange={(event) => event.target.value && setValue(event.target.value)}
        aria-label="Select date"
        className={cn(
          "h-12 rounded-xl border border-border bg-card pl-9 pr-4 text-sm text-foreground outline-none",
          "transition-colors duration-150 hover:bg-accent/40",
          "focus-visible:ring-2 focus-visible:ring-secondary/40 [color-scheme:light]"
        )}
      />
    </label>
  );
}

function ProfileMenu() {
  const { user, business, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  if (!user) return null;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        className="flex items-center gap-2 rounded-lg py-1.5 pl-1.5 pr-2 transition-colors duration-150 hover:bg-accent/50"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-primary">
          {initialsOf(user.name) || "?"}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block max-w-[9rem] truncate text-sm font-medium text-foreground">
            {user.name}
          </span>
          <span className="block max-w-[9rem] truncate text-xs text-muted">
            {business?.name || ROLE_LABELS[user.role] || ""}
          </span>
        </span>
        <motion.span
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          className="hidden text-muted sm:flex"
        >
          <ChevronDownIcon className="h-4 w-4" />
        </motion.span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute right-0 z-40 mt-2 w-56 origin-top-right rounded-lg border border-border bg-card p-1.5 shadow-md"
          >
            <div className="border-b border-border/70 px-3 py-2">
              <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                logout();
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-muted transition-colors duration-150 hover:bg-accent/60 hover:text-primary"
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

export function Topbar() {
  const { toggleMobileNav } = useUI();
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex h-20 shrink-0 items-center gap-3 border-b border-border/70 bg-background/95 px-4 backdrop-blur md:h-[84px] md:px-10">
      <button
        type="button"
        onClick={toggleMobileNav}
        aria-label="Toggle navigation"
        className="rounded-md p-1.5 text-muted transition-colors duration-150 hover:bg-accent/60 hover:text-primary md:hidden"
      >
        <MenuIcon className="h-5 w-5" />
      </button>

      {user && <Greeting />}

      {user && (
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <DateSelector />
          {user.role !== "SUPER_ADMIN" && <NotificationBell />}
          <ProfileMenu />
        </div>
      )}
    </header>
  );
}
