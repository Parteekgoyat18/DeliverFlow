"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Loading";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const reason = searchParams.get("reason");
  const next = searchParams.get("next") || "/dashboard";

  const [form, setForm] = useState({ email: "", password: "" });
  const [businesses, setBusinesses] = useState(null);
  const [selectedBusinessId, setSelectedBusinessId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function update(field) {
    return (event) => setForm((f) => ({ ...f, [field]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await login({
        email: form.email,
        password: form.password,
        businessId: businesses ? selectedBusinessId : undefined,
      });
      if (result.disambiguationRequired) {
        setBusinesses(result.businesses);
        return;
      }
      router.push(next);
    } catch (err) {
      setError(
        err.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : err.message || "Invalid email or password."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card p-6 shadow-sm">
      <h1 className="text-lg font-semibold text-foreground">
        Log in to DeliverFlow
      </h1>

      {reason === "expired" && (
        <p className="mt-3 rounded-md bg-warning-bg px-3 py-2 text-sm text-warning">
          Your session expired. Please log in again.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={update("email")}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={form.password}
          onChange={update("password")}
        />

        {businesses && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="businessId"
              className="text-sm font-medium text-foreground"
            >
              This email is used by multiple businesses — choose one
            </label>
            <select
              id="businessId"
              className="h-10 rounded-md border border-border bg-card px-3 text-sm text-foreground"
              value={selectedBusinessId}
              onChange={(event) => setSelectedBusinessId(event.target.value)}
              required
            >
              <option value="" disabled>
                Select a business
              </option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && <p className="text-sm text-danger">{error}</p>}

        <Button type="submit" isLoading={isSubmitting} className="mt-2">
          Log in
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        Registering a business?{" "}
        <Link
          href="/register"
          className="font-medium text-foreground hover:underline"
        >
          Create one
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Loading fullPage />}>
      <LoginForm />
    </Suspense>
  );
}
