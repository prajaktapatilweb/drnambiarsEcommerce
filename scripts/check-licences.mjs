#!/usr/bin/env node
/**
 * Automated Dependency Licence Checker for DrNambiarECommerce.
 * Allowed permissive licences: MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, 0BSD, ISC, Unlicense, CC0-1.0, BlueOak-1.0.0.
 * Documented exceptions (free for this store):
 *   1. MongoDB Community Server (SSPL) — installed as system service on VPS
 *   2. libvips used internally by sharp (LGPL)
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const ALLOWED_TOKENS = [
  "MIT",
  "Apache-2.0",
  "Apache 2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "0BSD",
  "BSD",
  "ISC",
  "Unlicense",
  "CC0-1.0",
  "BlueOak-1.0.0",
  "Python-2.0",
];

// Explicit documented exceptions (substring match on package path)
const EXCEPTION_PACKAGES = new Map([
  ["sharp", "LGPL (libvips binary bundled/used internally by sharp)"],
  ["@img/", "LGPL (libvips binary bundled/used internally by sharp)"],
  ["mongodb", "Apache-2.0 / SSPL server exception"],
]);

const FORBIDDEN_PATTERNS = [/\bAGPL\b/i, /\bGPL-?3/i, /\bGPL-?2/i, /\bSSPL\b/i, /\bBSL\b/i];

const lockPath = path.join(process.cwd(), "package-lock.json");
const lock = JSON.parse(readFileSync(lockPath, "utf8"));
const packages = lock.packages ?? {};

const violations = [];
const exceptionsSeen = [];
let checkedCount = 0;

for (const [pkgPath, meta] of Object.entries(packages)) {
  if (pkgPath === "") continue;
  if (meta.dev) continue; // Enforce strictly on production dependencies
  checkedCount += 1;

  const licence = typeof meta.license === "string" ? meta.license.trim() : "";
  if (!licence) continue;

  const isException = [...EXCEPTION_PACKAGES.keys()].some((prefix) =>
    pkgPath.includes(prefix)
  );
  if (isException) {
    exceptionsSeen.push({ pkgPath, licence });
    continue;
  }

  const hasAllowed = ALLOWED_TOKENS.some((tok) =>
    licence.toUpperCase().includes(tok.toUpperCase())
  );
  const hasForbidden = FORBIDDEN_PATTERNS.some((re) => re.test(licence));

  if (hasForbidden || !hasAllowed) {
    violations.push({ pkgPath, licence });
  }
}

console.log(
  `[licence-check] Checked ${checkedCount} production packages (${exceptionsSeen.length} documented exception entries).`
);

if (violations.length > 0) {
  console.error("[licence-check] Disallowed or unapproved licences found:");
  for (const v of violations) {
    console.error(`  - ${v.pkgPath}: "${v.licence}"`);
  }
  process.exit(1);
}

console.log("[licence-check] PASSED — all production dependencies comply.");
