import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'forma-redaction-'));
try {
  const bundle = join(dir, 'fixture.js');
  await build({ entryPoints: ['macos/tests/redactionFixture.js'], bundle: true, outfile: bundle,
    format: 'iife', define: { 'import.meta.url': '"https://localhost/fixture.js"' } });
  const binary = join(dir, 'verify');
  execFileSync('swiftc', ['-parse-as-library', '-module-cache-path', join(tmpdir(), 'forma-web-swift-cache'),
    'macos/tests/PDFRedactionTests.swift', '-o', binary], { stdio: 'inherit' });
  execFileSync(binary, [bundle], { stdio: 'inherit', timeout: 45000 });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
