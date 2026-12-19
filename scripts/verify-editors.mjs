import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, Packer, Paragraph } from 'docx';
import ExcelJS from 'exceljs';
import PptxGenJS from 'pptxgenjs';
import { PDFDocument } from 'pdf-lib';

const root = mkdtempSync(join(tmpdir(), 'forma-editors-'));
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
try {
  const books = new ExcelJS.Workbook();
  books.addWorksheet('Metrics').addRow(['Revenue', 42]);
  const deck = new PptxGenJS();
  deck.addSlide().addText('Launch', { x: 1, y: 1, w: 4, h: 1 });
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText('Page one');
  const files = {
    'Docs.docx': await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph('Original content')] }] })),
    'Lab.ipynb': JSON.stringify({ nbformat: 4, nbformat_minor: 5, cells: [{ id: 'a', cell_type: 'code', source: 'print(42)', outputs: [], metadata: {}, execution_count: null }], metadata: {} }),
    'Sheets.xlsx': await books.xlsx.writeBuffer(),
    'Slides.pptx': await deck.write({ outputType: 'nodebuffer' }),
    'Canvas.fcanvas': JSON.stringify({ format: 'forma-canvas', title: 'Example', elements: [{ id: 's', kind: 'text', x: 10, y: 10, width: 150, height: 50, text: 'Hello' }] }),
    'PDF.pdf': await pdf.save(),
  };
  // Use the installed web resources with a fresh in-memory website store per process.
  const source = readFileSync('macos/FormaHost.swift', 'utf8').split('// MARK: - Entry Point')[0]
    .replace('config.websiteDataStore = .default()', 'config.websiteDataStore = .nonPersistent()')
    .replaceAll('Bundle.main.resourceURL!', 'URL(fileURLWithPath: CommandLine.arguments[3])')
    .replace('FormaFileGrants(defaults: .standard)', 'FormaFileGrants(defaults: UserDefaults(suiteName: "test." + UUID().uuidString)!)');
  const host = join(root, 'Host.swift');
  writeFileSync(host, source);
  const socket = join(root, 'socket.o');
  run('xcrun', ['clang', '-c', 'macos/FormaSocketHTTP.c', '-o', socket]);
  const binary = join(root, 'editors');
  run('swiftc', ['-parse-as-library', '-module-cache-path', join(tmpdir(), 'forma-web-swift-cache'),
    '-import-objc-header', 'macos/FormaSocketHTTP.h', host, 'macos/tests/EditorSmokeTests.swift',
    ...['FileWatcher','Revision','PDFSearchOpen','WebAssetSnapshot','SemanticIndex','IndexConfig','DocExtractors','HTMLExtractor','VectorCacheBudget'].map(n => 'macos/Forma'+n+'.swift'),
    socket, '-lsqlite3', '-lcurl', '-o', binary]);
  for (const [name, data] of Object.entries(files)) {
    if (process.argv[3] && !process.argv.slice(3).includes(name.split('.')[0])) continue;
    const label = name.split('.')[0];
    const path = join(root, name);
    writeFileSync(path, data);
    const result = spawnSync(binary, [label.toLowerCase(), path, join(process.argv[2] || '/Applications', 'Forma '+label+'.app/Contents/Resources')],
      { stdio: 'inherit', timeout: 50000, env: { ...process.env, FORMA_INDEX_SUPPORT_DIR: join(root, 'index') } });
    if (result.status !== 0) process.exitCode = 1;
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
