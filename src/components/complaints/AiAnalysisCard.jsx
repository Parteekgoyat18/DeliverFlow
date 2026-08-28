"use client";

import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Loading";
import {
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_PRIORITY_LABELS,
  COMPLAINT_PRIORITY_BADGE_VARIANTS,
  COMPLAINT_SENTIMENT_LABELS,
  COMPLAINT_SENTIMENT_BADGE_VARIANTS,
  AI_ANALYSIS_STATUS_LABELS,
} from "@/lib/complaint";

/**
 * Renders the AI Analysis section a complaint's detail view — the frontend
 * half of AGENTS.md's "AI-assisted module" requirement. Every branch here
 * (PENDING/FAILED/UNAVAILABLE) is a normal, expected render state, not an
 * error boundary — the core complaint record is always complete and usable
 * even when this card shows no classification.
 */
export function AiAnalysisCard({ aiAnalysis, onRetry, isRetrying }) {
  const { status } = aiAnalysis;

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          AI Analysis
        </h2>
        {status !== "COMPLETED" && (
          <Badge variant={status === "PENDING" ? "info" : "neutral"}>
            {AI_ANALYSIS_STATUS_LABELS[status] ?? status}
          </Badge>
        )}
      </div>

      {status === "COMPLETED" && (
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted">Category</dt>
            <dd className="font-medium text-foreground">
              {COMPLAINT_CATEGORY_LABELS[aiAnalysis.category] ?? aiAnalysis.category}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted">Priority</dt>
            <Badge variant={COMPLAINT_PRIORITY_BADGE_VARIANTS[aiAnalysis.priority]}>
              {COMPLAINT_PRIORITY_LABELS[aiAnalysis.priority]}
            </Badge>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted">Sentiment</dt>
            <Badge variant={COMPLAINT_SENTIMENT_BADGE_VARIANTS[aiAnalysis.sentiment]}>
              {COMPLAINT_SENTIMENT_LABELS[aiAnalysis.sentiment]}
            </Badge>
          </div>
          <div>
            <dt className="text-muted">Recommended Action</dt>
            <dd className="mt-1 text-foreground">
              {aiAnalysis.recommendedAction}
            </dd>
          </div>
        </dl>
      )}

      {status === "PENDING" && <Loading label="Analyzing complaint…" />}

      {(status === "FAILED" || status === "UNAVAILABLE") && (
        <div className="mt-4">
          <p className="text-sm text-muted">
            {status === "UNAVAILABLE"
              ? "AI analysis isn't configured for this environment. The complaint is still logged and can be worked normally."
              : (aiAnalysis.error ?? "AI analysis failed.") +
                " The complaint is still logged and can be worked normally."}
          </p>
          {onRetry && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={onRetry}
              isLoading={isRetrying}
            >
              Retry analysis
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
