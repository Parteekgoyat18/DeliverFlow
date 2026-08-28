"use client";

import { useEffect, useRef, useState } from "react";
import api from "@/lib/axios";
import { Input } from "@/components/ui/Input";

/**
 * Search-as-you-type customer selector for order creation. Controlled via
 * `value` (the full selected customer object, or null) / `onChange`. All
 * setState calls stay inside the debounce timeout or its promise callbacks
 * (never synchronously in the effect body) — this codebase's
 * react-hooks/set-state-in-effect lint rule rejects the sync form, same
 * constraint CustomersPage.jsx's search debounce already works around.
 */
export function CustomerPicker({ value, onChange }) {
  const [query, setQuery] = useState(value?.name ?? "");
  const [results, setResults] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (value) return;
    const trimmed = query.trim();
    let ignore = false;

    const timer = setTimeout(() => {
      if (!trimmed) {
        setResults([]);
        return;
      }
      setIsLoading(true);
      api
        .get("/customers", { params: { search: trimmed, limit: 8 } })
        .then(({ data }) => {
          if (!ignore) setResults(data.customers);
        })
        .catch(() => {
          if (!ignore) setResults([]);
        })
        .finally(() => {
          if (!ignore) setIsLoading(false);
        });
    }, 300);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [query, value]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleSelect(customer) {
    onChange(customer);
    setQuery(customer.name);
    setIsOpen(false);
  }

  function handleClear() {
    onChange(null);
    setQuery("");
    setResults([]);
  }

  const showDropdown = isOpen && !value && query.trim().length > 0;

  return (
    <div ref={containerRef} className="relative">
      <Input
        label="Customer"
        required
        placeholder="Search by name or phone"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsOpen(true);
          if (value) onChange(null);
        }}
        onFocus={() => setIsOpen(true)}
        autoComplete="off"
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          className="mt-1 text-xs text-muted hover:underline"
        >
          Change customer
        </button>
      )}
      {showDropdown && (
        <div className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-border bg-card py-1 shadow-lg">
          {isLoading && (
            <p className="px-3 py-2 text-sm text-muted">
              Searching…
            </p>
          )}
          {!isLoading && results.length === 0 && (
            <p className="px-3 py-2 text-sm text-muted">
              No customers found.
            </p>
          )}
          {!isLoading &&
            results.map((customer) => (
              <button
                key={customer.id}
                type="button"
                onClick={() => handleSelect(customer)}
                className="flex w-full flex-col px-3 py-2 text-left text-sm hover:bg-accent"
              >
                <span className="font-medium text-foreground">
                  {customer.name}
                </span>
                <span className="text-xs text-muted">
                  {customer.phone}
                </span>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
