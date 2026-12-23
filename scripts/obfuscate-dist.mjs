import fs from 'fs';
import path from 'path';
import JavaScriptObfuscator from 'javascript-obfuscator';

const distDir = path.resolve(process.cwd(), 'dist');
const assetsDir = path.join(distDir, 'assets');

function removeSourceMaps(dir) {
  let removed = 0;
  if (!fs.existsSync(dir)) return removed;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      removed += removeSourceMaps(full);
    } else if (entry.name.endsWith('.map')) {
      fs.unlinkSync(full);
      removed += 1;
    }
  }
  return removed;
}

if (!fs.existsSync(assetsDir)) {
  console.log('[obfuscate-dist] No dist/assets directory found; skipping.');
  process.exit(0);
}

const mapsRemoved = removeSourceMaps(distDir);
if (mapsRemoved > 0) {
  console.log(`[obfuscate-dist] Removed ${mapsRemoved} source map file(s).`);
}

// Keep heavy third-party vendor chunks untouched for React 19, Three.js, Recharts, and PDF performance.
const SKIP_PREFIXES = ['vendor-'];
const jsFiles = fs
  .readdirSync(assetsDir)
  .filter((name) => name.endsWith('.js') && !SKIP_PREFIXES.some((prefix) => name.startsWith(prefix)));

let processed = 0;
for (const fileName of jsFiles) {
  const filePath = path.join(assetsDir, fileName);
  const code = fs.readFileSync(filePath, 'utf-8');

  // Skip empty or tiny glue chunks
  if (code.length < 200) continue;

  const result = JavaScriptObfuscator.obfuscate(code, {
    compact: true,
    controlFlowFlattening: false,
    deadCodeInjection: false,
    debugProtection: false,
    disableConsoleOutput: false,
    identifierNamesGenerator: 'hexadecimal',
    log: false,
    numbersToExpressions: false,
    renameGlobals: false,
    selfDefending: false,
    simplify: true,
    splitStrings: false,
    stringArray: true,
    stringArrayCallsTransform: false,
    stringArrayEncoding: ['base64'],
    stringArrayIndexShift: true,
    stringArrayRotate: true,
    stringArrayShuffle: true,
    stringArrayWrappersCount: 1,
    stringArrayWrappersType: 'variable',
    stringArrayThreshold: 0.75,
    unicodeEscapeSequence: false,
    sourceMap: false,
    target: 'browser',
    ignoreImports: true,
  });

  // Strip any trailing sourceMappingURL comment just in case
  const cleanOutput = result
    .getObfuscatedCode()
    .replace(/\/\/[#@]\s*sourceMappingURL=.*$/gm, '');

  fs.writeFileSync(filePath, cleanOutput, 'utf-8');
  processed += 1;
}

console.log(`[obfuscate-dist] Obfuscated ${processed} first-party bundle chunk(s) cleanly.`);
