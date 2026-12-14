import fs from 'node:fs';
import path from 'node:path';

const MAX_LINES = 350;
const SUPPRESSION_PATTERN =
  /\/\/\s*(biome-ignore|@ts-ignore|@ts-expect-error|eslint-disable)|\/\*\s*(biome-ignore|eslint-disable)/;
const DOUBLE_CAST_PATTERN = /\bas\s+unknown\s+as\b/;
const DOMAIN_MOCK_PATTERN = /\bvi\.mock\s*\(/;
const LEGACY_INTERNAL_IMPORT_PATTERN = /from\s+['"]\.\.\/.*(?:apps|packages)\/[^/'"]+\/src\//;
const LEGACY_WEB_SERVER_IMPORT_PATTERN = /from\s+['"]@riftpulse\/server(?:\/|['"])/;

const violations = [];

function walk(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, results);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

// 1. Check new workspaces: max 350 LOC, no suppressions, no `as unknown as`, no domain vi.mock()
for (const root of ['packages', 'apps']) {
  for (const file of walk(root)) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');

    if (lines.length > MAX_LINES) {
      violations.push(
        `[MAX_LINES] ${file} has ${lines.length} lines (max ${MAX_LINES}). Split by responsibility.`
      );
    }

    lines.forEach((line, index) => {
      if (SUPPRESSION_PATTERN.test(line)) {
        violations.push(
          `[NO_SUPPRESSION] ${file}:${index + 1} contains a gate-suppression comment. Fix the root cause instead.`
        );
      }
      if (DOUBLE_CAST_PATTERN.test(line)) {
        violations.push(
          `[NO_DOUBLE_CAST] ${file}:${index + 1} uses "as unknown as". Use Zod parsing or proper typing.`
        );
      }
      if (
        file.startsWith(`packages${path.sep}domain${path.sep}`) &&
        DOMAIN_MOCK_PATTERN.test(line)
      ) {
        violations.push(
          `[NO_DOMAIN_MOCK] ${file}:${index + 1} uses vi.mock() in packages/domain. Inject an InMemoryFake Port instead.`
        );
      }
    });
  }
}

// 2. Prevent legacy src/ and server/ from reaching into workspace internals via relative paths,
//    and prevent browser src/ from importing @riftpulse/server.
for (const legacyRoot of ['src', 'server']) {
  for (const file of walk(legacyRoot)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      if (LEGACY_INTERNAL_IMPORT_PATTERN.test(line)) {
        violations.push(
          `[NO_WORKSPACE_INTERNAL_IMPORT] ${file}:${index + 1} imports workspace internals via relative path. Use @riftpulse/* Public API exports.`
        );
      }
      if (legacyRoot === 'src' && LEGACY_WEB_SERVER_IMPORT_PATTERN.test(line)) {
        violations.push(
          `[NO_SERVER_IN_BROWSER] ${file}:${index + 1} imports @riftpulse/server inside browser src/. Move server callers to server/ or apps/server/.`
        );
      }
    });
  }
}

// 3. Check exact version pinning across all package.json manifests
const manifests = ['package.json'];
for (const root of ['packages', 'apps']) {
  if (!fs.existsSync(root)) continue;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const pkgPath = path.join(root, entry.name, 'package.json');
    if (fs.existsSync(pkgPath)) manifests.push(pkgPath);
  }
}

for (const manifest of manifests) {
  const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  for (const section of ['dependencies', 'devDependencies']) {
    const deps = pkg[section] ?? {};
    for (const [name, version] of Object.entries(deps)) {
      if (typeof version === 'string' && /^[\^~]/.test(version)) {
        violations.push(
          `[EXACT_PIN] ${manifest} -> ${section}.${name} uses "${version}". Pin an exact version without ^ or ~.`
        );
      }
    }
  }
}

if (violations.length > 0) {
  console.error('❌ Harness Hard Gate failed:\n');
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  '✔ Harness Hard Gate passed (max 350 LOC, no suppressions/double-casts, no domain vi.mock, no workspace internal imports, exact pinning).'
);
