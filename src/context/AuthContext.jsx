"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";

const AuthContext = createContext(null);

const INITIAL_STATE = { status: "loading", user: null, business: null };

async function fetchSession() {
  try {
    const { data } = await api.get("/auth/me");
    return { status: "authenticated", user: data.user, business: data.business };
  } catch {
    return { status: "unauthenticated", user: null, business: null };
  }
}

export function AuthProvider({ children }) {
  const router = useRouter();
  const [state, setState] = useState(INITIAL_STATE);

  useEffect(() => {
    let ignore = false;
    fetchSession().then((result) => {
      if (!ignore) setState(result);
    });
    return () => {
      ignore = true;
    };
  }, []);

  const refresh = useCallback(async () => {
    const result = await fetchSession();
    setState(result);
    return result;
  }, []);

  useEffect(() => {
    function handleExpired() {
      setState({ status: "unauthenticated", user: null, business: null });
      router.push("/login?reason=expired");
    }
    window.addEventListener("auth:expired", handleExpired);
    return () => window.removeEventListener("auth:expired", handleExpired);
  }, [router]);

  const login = useCallback(async ({ email, password, businessId }) => {
    const { data } = await api.post("/auth/login", { email, password, businessId });
    if (!data.disambiguationRequired) {
      setState({ status: "authenticated", user: data.user, business: data.business });
    }
    return data;
  }, []);

  const registerBusiness = useCallback(async (payload) => {
    const { data } = await api.post("/auth/register-business", payload);
    setState({ status: "authenticated", user: data.user, business: data.business });
    return data;
  }, []);

  const registerCustomer = useCallback(async (payload) => {
    const { data } = await api.post("/auth/register-customer", payload);
    setState({ status: "authenticated", user: data.user, business: data.business });
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setState({ status: "unauthenticated", user: null, business: null });
      router.push("/login");
    }
  }, [router]);

  const value = useMemo(
    () => ({ ...state, login, registerBusiness, registerCustomer, logout, refresh }),
    [state, login, registerBusiness, registerCustomer, logout, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
