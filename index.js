#!/usr/bin/env node

/**
 * index.js — Main entry point for the Scaler Agent CLI
 *
 * Implements an interactive conversational AI agent in the terminal.
 * The agent follows an agentic reasoning loop:
 *   START -> THINK -> TOOL -> OBSERVE -> THINK -> ... -> OUTPUT
 *
 * Features:
 * - Interactive readline-based chat interface
 * - Colored, formatted output for each reasoning step
 * - Conversation history management
 * - Robust JSON parsing with error recovery
 * - Graceful shutdown handling
 *
 * Usage:
 *   npm start
 *   node index.js
 */

import "dotenv/config";
import { createInterface } from "readline";
import { OpenAI } from "openai";
import chalk from "chalk";
import ora from "ora";
import { SYSTEM_PROMPT } from "./prompts.js";
import { TOOL_MAP } from "./tools.js";

// ─── Constants ───────────────────────────────────────────────────────────────

const MODEL = "llama-3.1-8b-instant"; // Groq free tier — smaller model to avoid daily token limits
const MAX_ITERATIONS = 30; // Safety limit to prevent infinite loops

// ─── Groq Client (OpenAI-compatible endpoint) ────────────────────────────────
// Groq provides an OpenAI-compatible REST API so we can reuse the OpenAI SDK.
// Free tier: no billing required, generous rate limits.
// Get a key at: https://console.groq.com/keys

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});

// ─── UI Helpers ──────────────────────────────────────────────────────────────

/**
 * Prints the welcome banner when the CLI starts.
 */
function printBanner() {
  console.log(
    chalk.cyan(`
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║     ${chalk.bold.white("🤖  Scaler Agent CLI")}                                     ║
║     ${chalk.gray("AI-powered website generator")}                              ║
║                                                              ║
║     ${chalk.dim("Type your instructions and the agent will")}                ║
║     ${chalk.dim("reason, plan, and build websites for you.")}                ║
║                                                              ║
║     ${chalk.yellow('Try: "Clone the Scaler Academy website"')}                  ║
║     ${chalk.dim('Type "exit" to quit')}                                      ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
`)
  );
}

/**
 * Formats and prints an agent step with appropriate color and icon.
 * @param {object} parsed - The parsed JSON step from the agent
 */
function printStep(parsed) {
  const { step, content, tool_name, tool_args } = parsed;

  switch (step) {
    case "START":
      console.log(chalk.cyan.bold("\n🚀 START ─────────────────────────────────"));
      console.log(chalk.cyan(`   ${content}`));
      break;

    case "THINK":
      console.log(chalk.yellow.bold("\n💭 THINK ─────────────────────────────────"));
      console.log(chalk.yellow(`   ${content}`));
      break;

    case "TOOL":
      console.log(chalk.magenta.bold("\n🔧 TOOL ──────────────────────────────────"));
      console.log(chalk.magenta(`   Action: ${content || "Calling tool"}`));
      console.log(chalk.magenta(`   Tool:   ${tool_name}`));
      if (tool_args) {
        // For writeFile, truncate content preview to avoid flooding the terminal
        const displayArgs = { ...tool_args };
        if (displayArgs.content && displayArgs.content.length > 200) {
          displayArgs.content = displayArgs.content.substring(0, 200) + `... (${displayArgs.content.length} chars total)`;
        }
        console.log(chalk.magenta(`   Args:   ${JSON.stringify(displayArgs, null, 2).split("\n").join("\n           ")}`));
      }
      break;

    case "OUTPUT":
      console.log(chalk.green.bold("\n✅ OUTPUT ────────────────────────────────"));
      console.log(chalk.green(`   ${content}`));
      console.log(chalk.green("──────────────────────────────────────────\n"));
      break;

    default:
      console.log(chalk.gray(`\n[${step}] ${content}`));
  }
}

/**
 * Prints the observation (tool result) in a styled format.
 * @param {string} result - The tool execution result
 */
function printObserve(result) {
  const preview = result.length > 500 ? result.substring(0, 500) + `\n   ... (${result.length} chars)` : result;
  console.log(chalk.blue.bold("\n👁  OBSERVE ──────────────────────────────"));
  console.log(chalk.blue(`   ${preview.split("\n").join("\n   ")}`));
}

// ─── JSON Parsing ────────────────────────────────────────────────────────────

/**
 * Attempts to parse JSON from the LLM response, handling common issues
 * like markdown code fences, trailing commas, and partial output.
 * @param {string} raw - Raw string from the LLM
 * @returns {object|null} Parsed JSON object or null if unparseable
 */
function parseAgentResponse(raw) {
  if (!raw) return null;

  let cleaned = raw.trim();

  // Strip markdown code fences if present
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/, "").replace(/\n?```\s*$/, "");
  }

  // Try direct parse first
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    // Ignore and try recovery strategies
  }

  // Bracket-matching: find the first complete JSON object
  const startIdx = cleaned.indexOf("{");
  if (startIdx !== -1) {
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = startIdx; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (escape) { escape = false; continue; }
      if (ch === "\\") { escape = true; continue; }
      if (ch === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (ch === "{") depth++;
      if (ch === "}") depth--;
      if (depth === 0) {
        const candidate = cleaned.substring(startIdx, i + 1);
        try {
          return JSON.parse(candidate);
        } catch (_) {
          // Try fixing trailing commas
          const fixed = candidate.replace(/,\s*}/g, "}").replace(/,\s*]/g, "]");
          try { return JSON.parse(fixed); } catch (_) { /* continue */ }
        }
        break;
      }
    }
  }

  return null;
}

// ─── Agent Loop ──────────────────────────────────────────────────────────────

/**
 * Runs the agentic reasoning loop for a single user message.
 * Continues iterating through START -> THINK -> TOOL -> OBSERVE -> OUTPUT
 * until the agent emits an OUTPUT step or hits the safety limit.
 *
 * @param {string} userMessage - The user's natural language instruction
 * @param {Array} conversationHistory - Running message history (mutated in place)
 */
async function runAgentLoop(userMessage, conversationHistory) {
  // Add the user's message to history
  conversationHistory.push({
    role: "user",
    content: userMessage,
  });

  let iterations = 0;

  while (iterations < MAX_ITERATIONS) {
    iterations++;

    // Show a spinner while waiting for the LLM
    const spinner = ora({
      text: chalk.dim("Agent is thinking..."),
      color: "cyan",
    }).start();

    let response;
    try {
      response = await client.chat.completions.create({
        model: MODEL,
        messages: conversationHistory,
        temperature: 0.3,
        max_tokens: 4000,
        response_format: { type: "json_object" },
      });
    } catch (err) {
      spinner.stop();
      console.log(chalk.red(`\n❌ API Error: ${err.message}`));
      if (err.message.includes("API key")) {
        console.log(chalk.yellow("   Make sure your OPENAI_API_KEY is set in the .env file."));
      }
      return;
    }

    spinner.stop();

    const rawContent = response.choices[0]?.message?.content;
    const parsed = parseAgentResponse(rawContent);

    if (!parsed) {
      console.log(chalk.red("\n❌ Failed to parse agent response:"));
      console.log(chalk.gray(rawContent?.substring(0, 300)));

      // Push the raw response and ask the agent to fix its format
      conversationHistory.push({
        role: "assistant",
        content: rawContent || "",
      });
      conversationHistory.push({
        role: "developer",
        content: JSON.stringify({
          step: "OBSERVE",
          content: "Your response was not valid JSON. Please respond with a single valid JSON object matching the required format.",
        }),
      });
      continue;
    }

    // Display the step
    printStep(parsed);

    // Prepare entry for conversation history, truncating large contents to save tokens
    const historyEntry = JSON.parse(JSON.stringify(parsed));
    if (historyEntry.step === "TOOL" && historyEntry.tool_args && historyEntry.tool_args.content) {
      if (historyEntry.tool_args.content.length > 500) {
        historyEntry.tool_args.content = historyEntry.tool_args.content.substring(0, 500) + "... [TRUNCATED TO SAVE TOKENS]";
      }
    }

    // Add to conversation history
    conversationHistory.push({
      role: "assistant",
      content: JSON.stringify(historyEntry),
    });

    // Handle based on step type
    if (parsed.step === "OUTPUT") {
      // Agent is done — break the loop
      break;
    }

    if (parsed.step === "TOOL") {
      const toolName = parsed.tool_name;
      const toolArgs = parsed.tool_args || {};

      // Check if tool exists
      if (!TOOL_MAP[toolName]) {
        const errorMsg = `Tool "${toolName}" is not available. Available tools: ${Object.keys(TOOL_MAP).join(", ")}`;
        printObserve(errorMsg);
        conversationHistory.push({
          role: "developer",
          content: JSON.stringify({ step: "OBSERVE", content: errorMsg }),
        });
        continue;
      }

      // Execute the tool
      const toolSpinner = ora({
        text: chalk.dim(`Executing ${toolName}...`),
        color: "magenta",
      }).start();

      let result;
      try {
        result = await TOOL_MAP[toolName](toolArgs);
      } catch (err) {
        result = `Tool execution error: ${err.message}`;
      }

      toolSpinner.stop();

      // Convert result to string if needed
      const resultStr = typeof result === "string" ? result : JSON.stringify(result, null, 2);

      printObserve(resultStr);

      // Feed the observation back to the agent
      conversationHistory.push({
        role: "developer",
        content: JSON.stringify({ step: "OBSERVE", content: resultStr }),
      });
    }

    // For START and THINK steps, the loop continues automatically
    // The agent will produce the next step
  }

  if (iterations >= MAX_ITERATIONS) {
    console.log(chalk.red(`\n⚠️  Agent reached the maximum iteration limit (${MAX_ITERATIONS}). Stopping.`));
  }
}

// ─── Main Entry Point ────────────────────────────────────────────────────────

/**
 * Main function — sets up the interactive readline interface
 * and manages the conversation loop.
 */
async function main() {
  // Validate API key — Groq (free, no billing needed)
  if (!process.env.GROQ_API_KEY) {
    console.log(chalk.red("\n❌ GROQ_API_KEY is not set!"));
    console.log(chalk.yellow("   1. Go to https://console.groq.com/keys"));
    console.log(chalk.yellow("   2. Create a free API key (no credit card needed)"));
    console.log(chalk.yellow("   3. Add it to your .env file: GROQ_API_KEY=gsk_...\n"));
    process.exit(1);
  }

  printBanner();

  // Initialize conversation with the system prompt
  const conversationHistory = [
    {
      role: "system",
      content: SYSTEM_PROMPT,
    },
  ];

  // Create the interactive readline interface
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  /**
   * Prompts the user for input and runs the agent loop.
   * Recurses to keep the conversation going.
   */
  function promptUser() {
    rl.question(chalk.cyan.bold("\n🧑 You: "), async (input) => {
      const trimmed = input.trim();

      // Handle empty input — just re-prompt
      if (!trimmed) {
        promptUser();
        return;
      }

      // Handle exit commands
      if (["exit", "quit", "q", "bye"].includes(trimmed.toLowerCase())) {
        console.log(chalk.cyan("\n👋 Goodbye! Thanks for using Scaler Agent CLI.\n"));
        rl.close();
        process.exit(0);
      }

      // Run the agent loop for this message
      await runAgentLoop(trimmed, conversationHistory);

      // Prompt again for the next message
      promptUser();
    });
  }

  // Start the conversation
  promptUser();

  // Handle Ctrl+C gracefully
  rl.on("close", () => {
    console.log(chalk.cyan("\n👋 Goodbye!\n"));
    process.exit(0);
  });
}

// Run the agent
main();
