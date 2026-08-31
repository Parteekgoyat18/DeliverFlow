/**
 * Local coding-agent CLI for maintaining this repo — not part of the app,
 * never deployed, never exposed to end users. Wraps @anthropic-ai/claude-agent-sdk
 * (the Claude Code harness as a library) with Read/Glob/Grep/WebSearch/WebFetch
 * auto-approved and Write/Edit/Bash gated behind a y/n prompt in this terminal.
 *
 * ESM (.mjs) on purpose: @anthropic-ai/claude-agent-sdk ships "type": "module"
 * and this project's package.json does not, so a plain .js file using
 * require() can't load it — .mjs sidesteps that without touching the app's
 * own CommonJS scripts (create-super-admin.js etc).
 *
 * Auth: picks up ANTHROPIC_AUTH_TOKEN (OAuth token from a Claude subscription,
 * e.g. `claude setup-token`) or ANTHROPIC_API_KEY from the environment or
 * .env.local — same resolution order Claude Code itself uses. No key is
 * passed explicitly; the bundled Claude Code binary resolves it.
 *
 * Usage:
 *   node scripts/dev-agent.mjs "Find and fix the bug in the order service"
 *   node scripts/dev-agent.mjs --resume=<sessionId> "keep going"
 *   node scripts/dev-agent.mjs --continue "one more thing"
 *   node scripts/dev-agent.mjs --model=claude-opus-5 "..."
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { query } from "@anthropic-ai/claude-agent-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.join(__dirname, "..");
const MAX_TURNS = 40;

function loadDotEnvLocal() {
  const envPath = path.join(PROJECT_ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;

  const contents = fs.readFileSync(envPath, "utf8");
  for (const line of contents.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (const raw of argv) {
    const match = /^--([^=]+)(?:=(.*))?$/.exec(raw);
    if (match) flags[match[1]] = match[2] ?? true;
    else positional.push(raw);
  }
  return { flags, positional };
}

function promptUser(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    })
  );
}

// Only reached for tools NOT in allowedTools below (Write, Edit, Bash, and
// any subagent/skill tools) — Read/Glob/Grep/WebSearch/WebFetch never hit this.
// Signature is positional (toolName, input, options), per CanUseTool in
// node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts — NOT a single
// {toolName, input} request object.
async function confirmToolUse(toolName, input) {
  console.log(`\n[dev-agent] wants to run ${toolName}:`);
  console.log(JSON.stringify(input, null, 2));
  const answer = await promptUser("Allow? [y/N] ");
  if (answer.trim().toLowerCase() === "y") return { behavior: "allow" };
  return { behavior: "deny", message: "The user denied this tool call." };
}

async function main() {
  loadDotEnvLocal();

  const { flags, positional } = parseArgs(process.argv.slice(2));
  let prompt = positional.join(" ").trim();
  if (!prompt) {
    prompt = (await promptUser("What should the agent do? ")).trim();
  }
  if (!prompt) {
    console.error(
      'Usage: node scripts/dev-agent.mjs "<prompt>" [--resume=<sessionId>] [--continue] [--model=<id>]'
    );
    process.exit(1);
  }

  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.error(
      "Neither ANTHROPIC_API_KEY nor ANTHROPIC_AUTH_TOKEN is set (checked process env and .env.local)."
    );
    process.exit(1);
  }

  let sessionId;
  try {
    for await (const message of query({
      prompt,
      options: {
        cwd: PROJECT_ROOT,
        settingSources: ["project"], // load this repo's CLAUDE.md/AGENTS.md
        systemPrompt: { type: "preset", preset: "claude_code" },
        allowedTools: ["Read", "Glob", "Grep", "WebSearch", "WebFetch"],
        canUseTool: confirmToolUse,
        maxTurns: MAX_TURNS,
        ...(flags.model ? { model: flags.model } : {}),
        ...(flags.resume ? { resume: flags.resume } : {}),
        ...(flags.continue ? { continue: true } : {}),
      },
    })) {
      if (message.type === "system" && message.subtype === "init") {
        sessionId = message.session_id;
      } else if (message.type === "assistant") {
        for (const block of message.message.content) {
          if (block.type === "text" && block.text) console.log(`\n${block.text}`);
          if (block.type === "tool_use") console.log(`\n[dev-agent] -> ${block.name}`);
        }
      } else if (message.type === "result") {
        console.log("\n---");
        if (message.subtype === "success") {
          console.log(message.result);
        } else {
          console.log(`Stopped: ${message.subtype}`);
        }
        const cost = message.total_cost_usd != null ? `$${message.total_cost_usd.toFixed(4)}` : "?";
        console.log(`Cost: ${cost} | Session: ${message.session_id}`);
      }
    }
  } catch (error) {
    if (!sessionId) {
      console.error("[dev-agent] session ended before producing any output:", error.message || error);
    }
    if (sessionId) {
      console.error(`Resume with: node scripts/dev-agent.mjs --resume=${sessionId} "<prompt>"`);
    }
    process.exitCode = 1;
  }
}

main();
