import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'forma-web-assets-'));
try {
  const binary = join(dir, 'web-asset-tests');
  execFileSync('swiftc', ['-module-cache-path', join(tmpdir(), 'forma-web-swift-cache'),
    'macos/FormaWebAssetSnapshot.swift', 'macos/tests/WebAssetSnapshotTests.swift', '-o', binary], { stdio: 'inherit' });
  execFileSync(binary, [], { stdio: 'inherit' });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
