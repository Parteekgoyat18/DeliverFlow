"use client";

import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";

/** A sort-field `Select` plus an asc/desc toggle — the reusable "Sort controls" this task asked for. */
export function SortControl({ sortBy, sortOrder, options, onSortByChange, onSortOrderChange }) {
  return (
    <div className="flex items-end gap-2">
      <Select label="Sort by" value={sortBy} onChange={onSortByChange} aria-label="Sort by">
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      <Button
        type="button"
        variant="outline"
        size="md"
        onClick={() => onSortOrderChange(sortOrder === "asc" ? "desc" : "asc")}
        aria-label={sortOrder === "asc" ? "Sort ascending" : "Sort descending"}
        title={sortOrder === "asc" ? "Ascending" : "Descending"}
      >
        {sortOrder === "asc" ? "↑ Asc" : "↓ Desc"}
      </Button>
    </div>
  );
}
