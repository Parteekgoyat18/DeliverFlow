"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { BUSINESS_TYPES, BUSINESS_TYPE_LABELS } from "@/lib/businessTypes";

export default function RegisterBusinessPage() {
  const router = useRouter();
  const { registerBusiness } = useAuth();

  const [form, setForm] = useState({
    businessName: "",
    businessType: "OTHER",
    name: "",
    email: "",
    password: "",
    phone: "",
  });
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
      await registerBusiness(form);
      router.push("/dashboard");
    } catch (err) {
      setError(
        err.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : err.message || "Registration failed."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card p-6 shadow-sm">
      <h1 className="text-lg font-semibold text-foreground">
        Register your business
      </h1>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <Input
          label="Business name"
          required
          value={form.businessName}
          onChange={update("businessName")}
        />

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="businessType"
            className="text-sm font-medium text-foreground"
          >
            Business type
          </label>
          <select
            id="businessType"
            className="h-10 rounded-md border border-border bg-card px-3 text-sm text-foreground"
            value={form.businessType}
            onChange={update("businessType")}
          >
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>
                {BUSINESS_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>

        <Input label="Your name" required value={form.name} onChange={update("name")} />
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
          autoComplete="new-password"
          required
          value={form.password}
          onChange={update("password")}
          helperText="At least 8 characters, with a letter and a number."
        />
        <Input label="Phone (optional)" value={form.phone} onChange={update("phone")} />

        {error && <p className="text-sm text-danger">{error}</p>}

        <Button type="submit" isLoading={isSubmitting} className="mt-2">
          Create business account
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-foreground hover:underline"
        >
          Log in
        </Link>
      </p>
    </div>
  );
}
