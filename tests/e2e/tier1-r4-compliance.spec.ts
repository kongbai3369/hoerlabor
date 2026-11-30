import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { gotoFreshApp, waitForListeningReady } from './helpers';

const WORKSPACE_ROOT = process.cwd();
const THREE_MB = 3 * 1024 * 1024;
const ONE_MB = 1 * 1024 * 1024;
const FORBIDDEN_MEDIA_EXT = /\.(mp4|mkv|avi|mov|webm)$/i;

function walkFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

test.describe('Tier 1 & Tier 2 — F10: Build, Lint, Runtime Cleanliness & Git File Size Compliance @r4', () => {
  test.describe.configure({ mode: 'serial' });

  test('T1-F10-01 npm run lint Passes With 0 Errors & 0 Warnings @r4', () => {
    const output = execSync('npm run lint', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf8',
    });
    expect(output).toMatch(/0 warnings/i);
    expect(output).toMatch(/0 errors/i);
  });

  test('T1-F10-02 npm run build (tsc -b && vite build) Passes @r4', () => {
    // Pass isolated outDir to vite build so concurrent vite preview workers serving dist/ are never interrupted
    const tempOutDir = path.join(
      WORKSPACE_ROOT,
      'test-results',
      `r4-build-verify-${process.pid}-${Date.now()}`
    );
    try {
      const output = execSync(`npm run build -- --outDir "${tempOutDir}"`, {
        cwd: WORKSPACE_ROOT,
        encoding: 'utf8',
      });
      expect(output).toContain('built in');
      expect(fs.existsSync(path.join(tempOutDir, 'index.html'))).toBe(true);
      expect(fs.existsSync(path.join(tempOutDir, 'assets'))).toBe(true);
      expect(fs.existsSync(path.join(WORKSPACE_ROOT, 'dist', 'index.html'))).toBe(true);
    } finally {
      fs.rmSync(tempOutDir, { recursive: true, force: true });
    }
  });

  test('T1-F10-03 Git Tracked & Staged Files Strictly <= 3 MB and Zero Media Binaries @r4', () => {
    const trackedRaw = execSync('git ls-files', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf8',
    });
    const stagedRaw = execSync('git diff --cached --name-only', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf8',
    });
    const candidates = Array.from(
      new Set(
        [...trackedRaw.split(/\r?\n/), ...stagedRaw.split(/\r?\n/)]
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

    expect(candidates.length).toBeGreaterThan(0);
    for (const relPath of candidates) {
      expect(relPath).not.toMatch(FORBIDDEN_MEDIA_EXT);
      const absPath = path.join(WORKSPACE_ROOT, relPath);
      if (fs.existsSync(absPath)) {
        const size = fs.statSync(absPath).size;
        expect(size, `${relPath} exceeds 3 MB`).toBeLessThanOrEqual(THREE_MB);
      }
    }
  });

  test('T1-F10-04 Zero Uncaught Console Errors / Page Errors / Broken Local Assets @r4', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedLocalAssets: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('response', (res) => {
      const url = res.url();
      if (url.startsWith('http://127.0.0.1:4173/') && res.status() >= 400) {
        failedLocalAssets.push(`${res.status()} ${url}`);
      }
    });

    await gotoFreshApp(page, '/');
    await waitForListeningReady(page, 64);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalAssets).toEqual([]);
  });

  test('T1-F10-05 Production Preview Smoke Serves Root and Hash Routes Without Crashes @r4', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const rootResp = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(rootResp?.status()).toBe(200);
    await expect(page.locator('#root')).not.toBeEmpty();

    await page.goto('about:blank');
    const hashResp = await page.goto('/#/nicos-weg', { waitUntil: 'domcontentloaded' });
    expect(hashResp?.status()).toBe(200);
    await expect(page.locator('#root')).not.toBeEmpty();
    expect(pageErrors).toEqual([]);
  });

  test('T2-F10-01 Individual JSON Size Check Across public/data/**/*.json (< 1 MB) @r4', () => {
    const dataFiles = walkFiles(path.join(WORKSPACE_ROOT, 'public', 'data')).filter((f) =>
      f.endsWith('.json')
    );
    expect(dataFiles.length).toBeGreaterThan(0);

    for (const file of dataFiles) {
      const size = fs.statSync(file).size;
      expect(size, `${file} exceeds 1 MB`).toBeLessThanOrEqual(ONE_MB);
    }
  });

  test('T2-F10-02 Bundle Chunk Size Check in dist/assets/ (Lazy Loading Hygiene) @r4', () => {
    const assetsDir = path.join(WORKSPACE_ROOT, 'dist', 'assets');
    expect(fs.existsSync(assetsDir)).toBe(true);
    const assetFiles = walkFiles(assetsDir);
    expect(assetFiles.length).toBeGreaterThan(0);

    for (const file of assetFiles) {
      const size = fs.statSync(file).size;
      // Verify 228 Nicos Weg transcripts are not statically bundled into a multi-MB main chunk
      expect(size, `${file} exceeds 1.5 MB`).toBeLessThanOrEqual(1.5 * 1024 * 1024);
    }
  });

  test('T2-F10-03 Strict TypeScript Check Across App and E2E Suite @r4', () => {
    const appResult = execSync('npx tsc -b', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf8',
    });
    expect(appResult).toBeDefined();

    const e2eResult = execSync(
      'npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck --types node tests/e2e/helpers.ts tests/e2e/tier1-listening-regression.spec.ts tests/e2e/tier1-r1-mobile-switch.spec.ts tests/e2e/tier1-nicos-weg.spec.ts tests/e2e/tier1-r4-compliance.spec.ts tests/e2e/tier2-boundaries.spec.ts tests/e2e/tier3-combinations.spec.ts tests/e2e/tier4-scenarios.spec.ts playwright.config.ts',
      {
        cwd: WORKSPACE_ROOT,
        encoding: 'utf8',
      }
    );
    expect(e2eResult).toBeDefined();
  });

  test('T2-F10-04 Workspace & Untracked Media Size Guard (Zero Files > 3 MB) @r4', () => {
    const statusRaw = execSync('git status --porcelain', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf8',
    });
    const changedPaths = statusRaw
      .split(/\r?\n/)
      .map((line) => line.slice(3).trim())
      .filter(Boolean);

    for (const relPath of changedPaths) {
      if (
        relPath.startsWith('test-results/') ||
        relPath.startsWith('playwright-report/') ||
        relPath.startsWith('blob-report/')
      ) {
        continue;
      }
      expect(relPath).not.toMatch(FORBIDDEN_MEDIA_EXT);
      const absPath = path.join(WORKSPACE_ROOT, relPath);
      if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
        expect(fs.statSync(absPath).size, `${relPath} > 3 MB`).toBeLessThanOrEqual(THREE_MB);
      }
    }
  });

  test('T2-F10-05 Static HTTP 206 Range Support & CORS-Safe Video Attribute Contract @r4', async ({
    page,
    request,
  }) => {
    const rangeRes = await request.get('/audio/tracks/goethe_a1_buero.mp3', {
      headers: { Range: 'bytes=0-1023' },
    });
    expect(rangeRes.status()).toBe(206);
    expect(rangeRes.headers()['accept-ranges']).toContain('bytes');
    expect(rangeRes.headers()['content-range']).toMatch(/^bytes 0-1023\/\d+/);

    await page.goto('/#/nicos-weg', { waitUntil: 'domcontentloaded' });
    const videoAttrCheck = await page.evaluate(() => {
      const video = document.querySelector('video');
      if (!video) return null;
      return {
        hasPlaysInline: video.playsInline || video.hasAttribute('playsinline'),
        hasCrossOrigin: video.hasAttribute('crossorigin'),
      };
    });
    if (videoAttrCheck !== null) {
      expect(videoAttrCheck.hasPlaysInline).toBe(true);
      expect(videoAttrCheck.hasCrossOrigin).toBe(false);
    }
  });
});
