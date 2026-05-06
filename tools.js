/**
 * tools.js — Tool implementations for the AI Agent
 *
 * Each tool is a function that the agent can invoke during its reasoning loop.
 * Tools handle file I/O, command execution, and browser operations.
 *
 * Exports:
 * - TOOL_MAP: Record mapping tool names to their handler functions
 * - Each tool function accepts a single args object and returns a string result
 */

import { exec } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import open from "open";

/**
 * Writes content to a file, creating parent directories if they don't exist.
 * @param {{ filePath: string, content: string }} args
 * @returns {Promise<string>} Success message with the file path written
 */
async function writeFile(args) {
  const { filePath, content } = args;
  const fullPath = path.resolve(process.cwd(), filePath);

  // Ensure parent directory exists
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, content, "utf-8");

  return `Successfully wrote ${content.length} characters to ${filePath}`;
}

/**
 * Reads and returns the content of a file.
 * @param {{ filePath: string }} args
 * @returns {Promise<string>} The file content or an error message
 */
async function readFile(args) {
  const { filePath } = args;
  const fullPath = path.resolve(process.cwd(), filePath);

  try {
    const content = await fs.readFile(fullPath, "utf-8");
    return content;
  } catch (err) {
    return `Error reading file: ${err.message}`;
  }
}

/**
 * Lists all files and directories inside the given directory path.
 * @param {{ dirPath: string }} args
 * @returns {Promise<string>} Comma-separated list of entries or error message
 */
async function listFiles(args) {
  const { dirPath } = args;
  const fullPath = path.resolve(process.cwd(), dirPath);

  try {
    const entries = await fs.readdir(fullPath, { withFileTypes: true });
    const result = entries.map((e) => {
      const suffix = e.isDirectory() ? "/" : "";
      return `${dirPath}${e.name}${suffix}`;
    });
    return result.length > 0 ? result.join(", ") : "(empty directory)";
  } catch (err) {
    return `Error listing directory: ${err.message}`;
  }
}

/**
 * Executes a shell command and returns its stdout.
 * Rejects dangerous commands (rm -rf /, sudo, etc.) for safety.
 * @param {{ cmd: string }} args
 * @returns {Promise<string>} Command output or error message
 */
async function executeCommand(args) {
  const { cmd } = args;

  // Basic safety check
  const forbidden = ["rm -rf /", "sudo rm", "mkfs", "dd if=", ":(){"];
  if (forbidden.some((f) => cmd.includes(f))) {
    return "Error: This command has been blocked for safety reasons.";
  }

  return new Promise((resolve) => {
    exec(cmd, { timeout: 30000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        resolve(`Command error: ${error.message}\n${stderr || ""}`);
      } else {
        resolve(stdout || stderr || "Command executed successfully (no output).");
      }
    });
  });
}

/**
 * Opens an HTML file in the user's default web browser.
 * @param {{ filePath: string }} args
 * @returns {Promise<string>} Success message
 */
async function openInBrowser(args) {
  const { filePath } = args;
  const fullPath = path.resolve(process.cwd(), filePath);

  try {
    await fs.access(fullPath);
    await open(fullPath);
    return `Opened ${filePath} in the default browser.`;
  } catch (err) {
    return `Error opening file: ${err.message}`;
  }
}

/**
 * Master mapping of tool names to their handler functions.
 * The agent references these names in its JSON responses.
 */
export const TOOL_MAP = {
  writeFile,
  readFile,
  listFiles,
  executeCommand,
  openInBrowser,
};
