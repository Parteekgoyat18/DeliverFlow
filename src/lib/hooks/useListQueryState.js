"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * URL-synced replacement for the filter/sort/page `useState`s every list
 * page previously kept purely locally (search/status/dateFrom/dateTo/page,
 * …) — refreshing or sharing a list URL now preserves the current filters.
 * Deliberately does NOT touch a page's fetch-result state
 * ({status,data,error}) or its reloadKey/retry() pattern; those stay exactly
 * as they are, just re-keyed off `values` instead of local state.
 *
 * `paramDefs` shape: `{ key: { default, isPage? } }`. Exactly one entry
 * should set `isPage: true` (the page-number param) — `setPage`/`page` read
 * and write it directly, and every *other* field's `setValue` call resets it
 * back to its default, mirroring the `setPage(1)` every existing list page's
 * filter `onChange` already called by hand.
 *
 * Reading `useSearchParams()` happens inside the lazy `useState` initializer
 * (a hook read, not a `ref`) — safe under this project's `react-hooks/refs`
 * lint rule. `setValue` only ever updates local `values` state; syncing that
 * to the URL via `router.replace()` is a separate `useEffect` keyed on
 * `values` — calling `router.replace()` (itself another component's state
 * update) from inside the `setValues` updater used to cause "Cannot update a
 * component while rendering a different component," which could leave the
 * router unable to process the very next navigation.
 *
 * One known simplification: browser back/forward is not reactively synced
 * back into `values` (the URL is only *read* once, on mount) — acceptable
 * for "persist filters in the URL" (reload/share both work), just not for
 * "back button restores the previous filter state" for a page whose filters
 * changed since it mounted.
 */
export function useListQueryState(paramDefs) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const pageKey = useMemo(
    () => Object.keys(paramDefs).find((key) => paramDefs[key].isPage) ?? "page",
    [paramDefs]
  );

  const [values, setValues] = useState(() => {
    const initial = {};
    for (const [key, def] of Object.entries(paramDefs)) {
      const raw = searchParams.get(key);
      if (raw == null || raw === "") {
        initial[key] = def.default;
        continue;
      }
      if (def.isPage) {
        const parsed = Number.parseInt(raw, 10);
        initial[key] = Number.isFinite(parsed) && parsed >= 1 ? parsed : def.default;
      } else {
        initial[key] = raw;
      }
    }
    return initial;
  });

  // Syncing the URL is a side effect of `values` changing — it must run in
  // an effect, never inside the `setValues` updater below. Calling
  // `router.replace()` (itself another component's state update) from
  // within a state updater function runs it during React's render phase,
  // which triggers "Cannot update a component while rendering a different
  // component" and can leave the router unable to process the next
  // navigation (observed as `<Link>` clicks silently failing to navigate
  // right after a filter/page change on the same list page).
  useEffect(() => {
    const params = new URLSearchParams();
    for (const [key, def] of Object.entries(paramDefs)) {
      const value = values[key];
      if (
        value === undefined ||
        value === null ||
        value === "" ||
        value === def.default
      ) {
        continue;
      }
      params.set(key, String(value));
    }
    const queryString = params.toString();
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
      scroll: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- paramDefs is a per-page constant object literal; including it would re-run this effect every render.
  }, [values, pathname, router]);

  const setValue = useCallback(
    (key, value) => {
      setValues((prev) => {
        const defaultPage = paramDefs[pageKey]?.default ?? 1;
        return key === pageKey
          ? { ...prev, [key]: value }
          : { ...prev, [key]: value, [pageKey]: defaultPage };
      });
    },
    [paramDefs, pageKey]
  );

  const setPage = useCallback((page) => setValue(pageKey, page), [setValue, pageKey]);

  return { values, setValue, page: values[pageKey], setPage };
}
