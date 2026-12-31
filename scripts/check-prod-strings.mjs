import fs from "node:fs";
import path from "node:path";

/**
 * Production build guard: scans `.next/static/chunks` for dev-only strings
 * that must NOT leak into production client bundles when NEXT_PUBLIC_DATA_SOURCE=api.
 *
 * Run via: `node scripts/check-prod-strings.mjs` (pass `--strict` for live API builds).
 */
const STRICT = process.argv.includes("--strict") || process.env.NEXT_PUBLIC_DATA_SOURCE === "api";
const CHUNKS_DIR = path.join(process.cwd(), ".next", "static", "chunks");

const ALWAYS_FORBIDDEN = [
  "Chaos Mode (Dev)",
  "Open dev Chaos Mode network simulator",
];

const STRICT_API_FORBIDDEN = [
  "Issued IDs (Auto-Fill)",
  "Admin@123",
  "Password@123",
  "Poc@12345",
  "View@12345",
];

function collectJsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(full, out);
    else if (entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

if (!fs.existsSync(CHUNKS_DIR)) {
  console.error(`Build output missing: ${CHUNKS_DIR}. Run "npm run build" first.`);
  process.exit(1);
}

const files = collectJsFiles(CHUNKS_DIR);
const patterns = STRICT
  ? [...ALWAYS_FORBIDDEN, ...STRICT_API_FORBIDDEN]
  : ALWAYS_FORBIDDEN;

const findings = [];
for (const file of files) {
  const content = fs.readFileSync(file, "utf8");
  for (const needle of patterns) {
    if (content.includes(needle)) {
      findings.push({ file: path.relative(process.cwd(), file), needle });
    }
  }
}

if (findings.length > 0) {
  console.error("Production bundle guard FAILED — forbidden dev strings found:");
  for (const f of findings) {
    console.error(`  - "${f.needle}" in ${f.file}`);
  }
  process.exit(1);
}

console.log(
  `Production bundle guard PASSED (${files.length} chunks scanned, mode: ${
    STRICT ? "strict/api" : "mock"
  }).`
);
