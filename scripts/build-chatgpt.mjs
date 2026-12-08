#!/usr/bin/env node
// Builds dist/seosorted-chatgpt.zip, the package uploaded at platform.openai.com/plugins.
// Layout: plugin.json, mcp.json, assets/, skills/ at the ZIP root.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const stage = join(root, "dist", "chatgpt");
const zip = join(root, "dist", "seosorted-chatgpt.zip");

// Skills that need a local machine (Python, Lighthouse) cannot run inside ChatGPT.
const EXCLUDED_SKILLS = new Set(["technical-audit-report"]);

const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1); };

const plugin = JSON.parse(readFileSync(join(root, "chatgpt", "plugin.json"), "utf8"));
const mcp = JSON.parse(readFileSync(join(root, "chatgpt", "mcp.json"), "utf8"));
const ui = plugin.extensions["com.openai"].interface;
const review = plugin.extensions["com.openai"].review;

if (ui.displayName.length > 30) fail(`displayName ${ui.displayName.length} > 30`);
if (ui.shortDescription.length > 30) fail(`shortDescription ${ui.shortDescription.length} > 30`);
if (ui.longDescription.length > 4000) fail(`longDescription ${ui.longDescription.length} > 4000`);
if (plugin.description.length > 1024) fail(`description ${plugin.description.length} > 1024`);
if (plugin.keywords.length > 25) fail("more than 25 keywords");
if (ui.capabilities.some((c) => c.length > 120)) fail("a capability is over 120 chars");
if (ui.defaultPrompt.length > 3 || ui.defaultPrompt.some((p) => p.length > 128)) fail("defaultPrompt: max 3, 128 chars each");
if (review.test_cases.positive.length !== 5) fail("need exactly 5 positive test cases");
if (review.test_cases.negative.length !== 3) fail("need exactly 3 negative test cases");
if (Object.keys(mcp.mcpServers).length !== 1) fail("exactly one MCP server is allowed");

rmSync(join(root, "dist"), { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(join(root, "chatgpt"), stage, { recursive: true });

const skills = readdirSync(join(root, "skills")).filter(
  (name) => statSync(join(root, "skills", name)).isDirectory() && !EXCLUDED_SKILLS.has(name),
);
for (const name of skills) {
  cpSync(join(root, "skills", name), join(stage, "skills", name), {
    recursive: true,
    filter: (src) => !src.endsWith(".DS_Store"),
  });
  if (`${plugin.name}:${name}`.length > 64) fail(`skill id ${plugin.name}:${name} > 64 chars`);
}

for (const path of [ui.logo, ui.composerIcon, plugin.extensions["com.openai"].onboardingSkill]) {
  if (!existsSync(join(stage, path))) fail(`missing file ${path}`);
}

execFileSync("zip", ["-r", "-q", "-X", zip, ".", "-x", "*.DS_Store"], { cwd: stage });
console.log(`✓ ${skills.length} skills → ${zip}`);
