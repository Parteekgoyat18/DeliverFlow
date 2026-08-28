import { env } from "@/server/config/env";
import { getAnthropicClient, isAiConfigured } from "@/server/utils/anthropicClient";
import {
  COMPLAINT_CATEGORY_VALUES,
  COMPLAINT_PRIORITY_VALUES,
  COMPLAINT_SENTIMENT_VALUES,
  AI_ANALYSIS_STATUS,
} from "@/server/constants/complaint";
import { aiComplaintAnalysisSchema } from "@/server/validation/complaint.validation";

// Classification is a single short-lived call, not a chat — bound it well
// under the request lifetime of the route that triggers it so an AI outage
// degrades to "unavailable" in seconds rather than hanging the complaint
// submission.
const REQUEST_TIMEOUT_MS = 15_000;

const COMPLAINT_ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    category: { type: "string", enum: COMPLAINT_CATEGORY_VALUES },
    priority: { type: "string", enum: COMPLAINT_PRIORITY_VALUES },
    sentiment: { type: "string", enum: COMPLAINT_SENTIMENT_VALUES },
    recommendedAction: { type: "string" },
  },
  required: ["category", "priority", "sentiment", "recommendedAction"],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `You triage customer complaints for a local delivery-operations business (bakeries, pharmacies, restaurants, and similar). Classify the complaint strictly from the text given — never invent details the customer didn't state.

category: the single best-fitting complaint type.
priority: how urgently operations staff should act (URGENT for safety/health/legal-risk issues, HIGH for a clearly upset customer or a still-unresolved order problem, MEDIUM/LOW otherwise).
sentiment: the customer's emotional tone as written.
recommendedAction: one concrete next step for the operations team, under 25 words.`;

function buildUserMessage(description) {
  return `Customer complaint:\n"""\n${description}\n"""`;
}

/**
 * Classifies a single complaint's free-text description into a structured
 * category/priority/sentiment/recommendedAction. Deliberately never throws —
 * every failure mode (no API key, network error, safety refusal, malformed
 * response) resolves to a result object the caller stores as-is, so logging
 * or viewing a complaint never breaks when AI is unavailable.
 */
export async function classifyComplaint(description) {
  if (!isAiConfigured()) {
    return {
      status: AI_ANALYSIS_STATUS.UNAVAILABLE,
      error: "AI analysis is not configured for this environment",
    };
  }

  let response;
  try {
    const client = getAnthropicClient();
    response = await client.messages.create(
      {
        model: env.ANTHROPIC_MODEL,
        max_tokens: 2048,
        output_config: {
          effort: "low",
          format: { type: "json_schema", schema: COMPLAINT_ANALYSIS_SCHEMA },
        },
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserMessage(description) }],
      },
      { timeout: REQUEST_TIMEOUT_MS }
    );
  } catch {
    return {
      status: AI_ANALYSIS_STATUS.FAILED,
      error: "Could not reach the AI service — please try again",
    };
  }

  if (response.stop_reason === "refusal") {
    return {
      status: AI_ANALYSIS_STATUS.FAILED,
      error: "AI declined to analyze this complaint",
    };
  }

  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock) {
    return { status: AI_ANALYSIS_STATUS.FAILED, error: "AI returned no analysis" };
  }

  let parsed;
  try {
    parsed = JSON.parse(textBlock.text);
  } catch {
    return { status: AI_ANALYSIS_STATUS.FAILED, error: "AI response was not valid JSON" };
  }

  // Backend validation of the AI response, independent of the schema
  // already requested via output_config.format — never trust the model's
  // output blind before it's written to the database.
  const validated = aiComplaintAnalysisSchema.safeParse(parsed);
  if (!validated.success) {
    return {
      status: AI_ANALYSIS_STATUS.FAILED,
      error: "AI response did not match the expected format",
    };
  }

  return {
    status: AI_ANALYSIS_STATUS.COMPLETED,
    category: validated.data.category,
    priority: validated.data.priority,
    sentiment: validated.data.sentiment,
    recommendedAction: validated.data.recommendedAction,
    error: null,
  };
}
