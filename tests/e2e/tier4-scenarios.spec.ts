import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  clickPlaySentence,
  getSegmentCard,
  getTrackAudioState,
  getVideoState,
  gotoFreshApp,
  listeningNavButton,
  nicosCueCards,
  nicosCueChinese,
  nicosCueGerman,
  nicosCuePlayButtons,
  nicosEpisodeCards,
  nicosLevelTab,
  nicosModeButton,
  nicosPageRoot,
  nicosPlayToggle,
  nicosSpeedControl,
  openNicosWeg,
  openTrackLibrary,
  openVocabPane,
  selectTrackByTitle,
  setListeningDisplayMode,
  throttleAudioRangeRequests,
  waitForListeningReady,
  waitForNicosCatalogLoaded,
  waitForVideoMetadata,
  withDesktopPage,
  withMobilePage,
} from './helpers';

test.describe('Tier 4 — Real-World Application Scenarios (6 Scenarios)', () => {
  test('T4-01 Mobile Commute: Intensive Sentence Drilling (Wegbeschreibung im Betriebsrat) @r1 @regression', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await throttleAudioRangeRequests(mobilePage, '**/audio/tracks/goethe_a1_buero.mp3*', 350, 0);

      await openTrackLibrary(mobilePage);
      await mobilePage.locator('aside').first().getByRole('button', { name: /^A1\s+\d+$/ }).click();
      await mobilePage
        .locator('aside')
        .first()
        .locator('button')
        .filter({ has: mobilePage.locator('h3', { hasText: 'Wegbeschreibung im Betriebsrat' }) })
        .first()
        .click();
      await expect(mobilePage.locator('main h2')).toContainText('Wegbeschreibung im Betriebsrat');

      // Listen to S3 first, then tap S1 播此句 once to catch missed sentence
      await clickPlaySentence(mobilePage, 2);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 8_000,
        })
        .toBeGreaterThanOrEqual(11.4);

      await clickPlaySentence(mobilePage, 0);
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('1/3');
      await mobilePage.waitForTimeout(2000);
      expect((await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused).toBe(false);

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 6_000,
        })
        .toBe(true);

      // Switch to blind mode, replay S1, peek, star S1, and bookmark vocab
      await setListeningDisplayMode(mobilePage, '盲听');
      await clickPlaySentence(mobilePage, 0);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 7_000,
        })
        .toBe(true);

      await getSegmentCard(mobilePage, 0).getByRole('button', { name: '核对原文' }).click();
      await expect(getSegmentCard(mobilePage, 0)).toContainText('Betriebsrat');
      await getSegmentCard(mobilePage, 0).getByTitle('标记为重点难句').click();
      await expect(mobilePage.locator('main header')).toContainText('难句本 (1)');

      await openVocabPane(mobilePage);
      const vocabAside = mobilePage.locator('aside').nth(1);
      await expect(vocabAside).toContainText('Betriebsrat');
      await vocabAside.getByTitle('加入生词本').first().click();
      await expect(vocabAside.getByRole('button', { name: '生词本 (1)' })).toBeVisible();
    });
  });

  test('T4-02 Desktop Exam Prep: Dictation & Anki Export Workflow @regression', async ({
    browser,
    page,
  }) => {
    await withDesktopPage(browser, page, async (desktopPage) => {
      await gotoFreshApp(desktopPage);
      await waitForListeningReady(desktopPage, 64);

      const aside = desktopPage.locator('aside').first();
      await aside.getByRole('button', { name: /^A1\s+\d+$/ }).click();
      await selectTrackByTitle(desktopPage, 'Im Kaufhaus: Beratung beim Pulloverkauf');

      await setListeningDisplayMode(desktopPage, '听写');
      await desktopPage.locator('main h2').click();
      await desktopPage.keyboard.press('Digit1');
      await expect(desktopPage.locator('footer')).toContainText('第 1/3 句');
      await desktopPage.keyboard.press('Space');

      const inputs = desktopPage.locator('main input[type="text"]');
      await inputs.nth(0).fill('Entschuldigung');
      await expect(desktopPage.locator('main header')).toContainText('1/');

      await desktopPage.locator('main header').getByRole('button', { name: '答案' }).click();
      await expect(desktopPage.locator('main')).toContainText('答案:');

      const vocabAside = desktopPage.locator('aside').nth(1);
      await vocabAside.getByRole('button', { name: '自测遮义' }).click();
      await expect(vocabAside.locator('.blur-sm').first()).toBeVisible();
      await vocabAside.getByTitle('加入生词本').first().click();

      const downloadPromise = desktopPage.waitForEvent('download');
      await vocabAside.getByRole('button', { name: '下载 .tsv' }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe('anki-deutsch-A1-goethe-a1-pullover-01.tsv');
    });
  });

  test('T4-03 Desktop Nicos Weg A1 Episode Full Study Cycle (Blind -> DE Only 0.75x -> Bilingual) @nicos-weg @r2 @r3', async ({
    browser,
    page,
  }) => {
    await withDesktopPage(browser, page, async (desktopPage) => {
      await gotoFreshApp(desktopPage);
      await waitForListeningReady(desktopPage, 64);

      await openNicosWeg(desktopPage);
      await waitForNicosCatalogLoaded(desktopPage);
      await nicosLevelTab(desktopPage, 'A1').click();

      const detailPromise = desktopPage.waitForResponse((r) =>
        r.url().includes('/data/nicos-weg/episodes/')
      );
      await nicosEpisodeCards(desktopPage).first().click();
      const detail = (await (await detailPromise).json()) as {
        cues: Array<{ startTime: number; endTime: number }>;
      };
      await waitForVideoMetadata(desktopPage, 20_000);

      // Step 1: Blind full watch
      await nicosModeButton(desktopPage, 'blind').click();
      await nicosPlayToggle(desktopPage).click();
      await expect
        .poll(async () => (await getVideoState(desktopPage)).currentTime, { timeout: 10_000 })
        .toBeGreaterThan(1.0);
      await nicosPlayToggle(desktopPage).click();

      // Step 2: de_only at 0.75x single-sentence drill
      await nicosModeButton(desktopPage, 'de_only').click();
      await nicosSpeedControl(desktopPage, '0.75').click();
      const cue2 = detail.cues[1] ?? detail.cues[0];
      await nicosCuePlayButtons(desktopPage).nth(detail.cues[1] ? 1 : 0).click();
      expect((await getVideoState(desktopPage)).playbackRate).toBeCloseTo(0.75, 2);

      const waitMs = Math.ceil(((cue2.endTime - cue2.startTime) / 0.75) * 1000) + 5_000;
      await expect
        .poll(async () => (await getVideoState(desktopPage)).paused, { timeout: waitMs })
        .toBe(true);

      // Step 3: Bilingual confirmation
      await nicosModeButton(desktopPage, 'bilingual').click();
      const cueCard = nicosCueCards(desktopPage).first();
      await expect(nicosCueGerman(cueCard)).toBeVisible();
      await expect(nicosCueChinese(cueCard)).toBeVisible();
    });
  });

  test('T4-04 Mobile Nicos Weg Shadowing Session Across A2 & B1 @nicos-weg @r2 @r3', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);

      await openNicosWeg(mobilePage);
      await waitForNicosCatalogLoaded(mobilePage);
      await nicosLevelTab(mobilePage, 'A2').click();
      const detailPromise = mobilePage.waitForResponse((r) =>
        r.url().includes('/data/nicos-weg/episodes/')
      );
      await nicosEpisodeCards(mobilePage).first().click();
      const detail = (await (await detailPromise).json()) as {
        cues: Array<{ startTime: number; endTime: number }>;
      };
      await waitForVideoMetadata(mobilePage, 20_000);

      await nicosSpeedControl(mobilePage, '1.25').click();
      await nicosModeButton(mobilePage, 'de_only').click();

      for (const idx of [0, 2, 4]) {
        if (idx < detail.cues.length) {
          await nicosCuePlayButtons(mobilePage).nth(idx).click();
          const cue = detail.cues[idx];
          const waitMs = Math.ceil(((cue.endTime - cue.startTime) / 1.25) * 1000) + 5_000;
          await expect
            .poll(async () => (await getVideoState(mobilePage)).paused, { timeout: waitMs })
            .toBe(true);
        }
      }

      // Switch to B1 Episode 1 and verify 1.25x & de_only persist
      await nicosLevelTab(mobilePage, 'B1').click();
      await nicosEpisodeCards(mobilePage).first().click();
      await waitForVideoMetadata(mobilePage, 20_000);
      expect((await getVideoState(mobilePage)).playbackRate).toBeCloseTo(1.25, 2);
      await expect(nicosCueChinese(nicosCueCards(mobilePage).first())).toBeHidden();

      // Return cleanly to HörLabor
      await listeningNavButton(mobilePage).click();
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toBeVisible();
    });
  });

  test('T4-05 Multi-Day Persistence & Cross-Module Context Recovery @nicos-weg @r2 @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    await page.locator('aside').first().getByRole('button', { name: /^TestDaF\s+\d+$/ }).click();
    const firstTestDafTitle = await page
      .locator('aside')
      .first()
      .locator('div.flex-1.overflow-y-auto > button h3')
      .first()
      .innerText();
    await selectTrackByTitle(page, firstTestDafTitle);
    await setListeningDisplayMode(page, '纯德');
    await openVocabPane(page);
    await page.locator('aside').nth(1).getByTitle('加入生词本').first().click();

    await openNicosWeg(page);
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'B1').click();
    await nicosEpisodeCards(page).first().click();
    await nicosSpeedControl(page, '1.5').click();
    await nicosModeButton(page, 'blind').click();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(nicosPageRoot(page)).toBeVisible({ timeout: 10_000 });
    await waitForNicosCatalogLoaded(page);
    await expect
      .poll(async () => (await getVideoState(page)).playbackRate, { timeout: 10_000 })
      .toBeCloseTo(1.5, 2);

    await listeningNavButton(page).click();
    await expect(page.locator('main h2')).toContainText(firstTestDafTitle);
    await openVocabPane(page);
    await expect(page.locator('aside').nth(1).getByRole('button', { name: '生词本 (1)' })).toBeVisible();
  });

  test('T4-06 Pre-Deployment Release & R4 Compliance Gate @r4', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    const lintOutput = execSync('npm run lint', { cwd: process.cwd(), encoding: 'utf8' });
    expect(lintOutput).toMatch(/0 errors/i);

    const tracked = execSync('git ls-files', { cwd: process.cwd(), encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean);
    for (const rel of tracked) {
      expect(rel).not.toMatch(/\.(mp4|mkv|avi|mov|webm)$/i);
      const full = path.join(process.cwd(), rel);
      if (fs.existsSync(full)) {
        expect(fs.statSync(full).size).toBeLessThanOrEqual(3 * 1024 * 1024);
      }
    }

    const resRoot = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(resRoot?.status()).toBe(200);
    await waitForListeningReady(page, 64);

    await page.goto('about:blank');
    const resHash = await page.goto('/#/nicos-weg', { waitUntil: 'domcontentloaded' });
    expect(resHash?.status()).toBe(200);
    await expect(page.locator('#root')).not.toBeEmpty();
    expect(errors).toEqual([]);
  });
});
