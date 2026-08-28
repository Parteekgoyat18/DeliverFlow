"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

/**
 * Shared shell for every analytics chart: title/description, a
 * chart↔table toggle (the table is the WCAG-clean equivalent of the chart —
 * dataviz skill's table-view requirement), and an empty state. The chart
 * and table bodies are supplied by the caller so this stays a pure layout
 * component.
 */
export function ChartCard({ title, description, isEmpty, emptyMessage, table, children }) {
  const [showTable, setShowTable] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {!isEmpty && table && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowTable((v) => !v)}
            >
              {showTable ? "View chart" : "View table"}
            </Button>
          )}
        </div>

        {isEmpty ? (
          <p className="py-12 text-center text-sm text-muted">{emptyMessage}</p>
        ) : showTable ? (
          table
        ) : (
          children
        )}
      </Card>
    </motion.div>
  );
}
