"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const [isMobileNavOpen, setMobileNavOpen] = useState(false);
  // Tablet-only rail collapse (icon-only sidebar) — desktop always shows the
  // full sidebar regardless of this flag; see Sidebar.jsx's md:/lg: widths.
  const [isSidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Shared so both the sidebar shortcut button and OrderAssistantWidget's
  // own floating trigger open/close the same chat instance.
  const [isAiAssistantOpen, setAiAssistantOpen] = useState(false);

  const openMobileNav = useCallback(() => setMobileNavOpen(true), []);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);
  const toggleMobileNav = useCallback(() => setMobileNavOpen((open) => !open), []);
  const toggleSidebarCollapsed = useCallback(
    () => setSidebarCollapsed((collapsed) => !collapsed),
    []
  );
  const openAiAssistant = useCallback(() => setAiAssistantOpen(true), []);
  const closeAiAssistant = useCallback(() => setAiAssistantOpen(false), []);
  const toggleAiAssistant = useCallback(() => setAiAssistantOpen((open) => !open), []);

  const value = useMemo(
    () => ({
      isMobileNavOpen,
      openMobileNav,
      closeMobileNav,
      toggleMobileNav,
      isSidebarCollapsed,
      toggleSidebarCollapsed,
      isAiAssistantOpen,
      openAiAssistant,
      closeAiAssistant,
      toggleAiAssistant,
    }),
    [
      isMobileNavOpen,
      openMobileNav,
      closeMobileNav,
      toggleMobileNav,
      isSidebarCollapsed,
      toggleSidebarCollapsed,
      isAiAssistantOpen,
      openAiAssistant,
      closeAiAssistant,
      toggleAiAssistant,
    ]
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  const context = useContext(UIContext);
  if (!context) {
    throw new Error("useUI must be used within a UIProvider");
  }
  return context;
}
