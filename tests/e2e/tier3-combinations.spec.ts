import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  clickPlaySentence,
  closeMobileDrawer,
  getAllPlayingTrackAudios,
  getSegmentCard,
  getTrackAudioState,
  getVideoState,
  gotoFreshApp,
  isMobileViewport,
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
  nicosQualityToggle,
  nicosSearchInput,
  nicosSpeedControl,
  nicosUnitFilter,
  openMobileDrawer,
  openNicosWeg,
  openTrackLibrary,
  selectTrackByTitle,
  setListeningDisplayMode,
  setListeningSpeed,
  toggleListeningLoop,
  waitForListeningReady,
  waitForNicosCatalogLoaded,
  waitForVideoMetadata,
  withDesktopPage,
  withMobilePage,
} from './helpers';

test.describe('Tier 3 — Cross-Feature Combinations (14 Cases)', () => {
  test('T3-01 Mobile Touch + R1 播此句 + Speed 1.5x + 纯德 Mode @r1 @regression', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await setListeningSpeed(mobilePage, '1.5x');
      await setListeningDisplayMode(mobilePage, '纯德');
      await expect(mobilePage.locator('main')).not.toContainText(
        '啊，不好意思，请问企业职工委员会的施耐德先生在哪里？'
      );

      await clickPlaySentence(mobilePage, 2);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 6_000,
        })
        .toBeGreaterThanOrEqual(11.3);

      await clickPlaySentence(mobilePage, 0);
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('1/3');
      await mobilePage.waitForTimeout(1500);

      const st = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(st?.paused).toBe(false);
      expect(st?.playbackRate).toBeCloseTo(1.5, 2);

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 5_000,
        })
        .toBe(true);
    });
  });

  test('T3-02 Mobile Touch + R1 播此句 + 盲听 Mode + Peek @r1 @regression', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await setListeningDisplayMode(mobilePage, '盲听');
      await expect(getSegmentCard(mobilePage, 0).locator('.blur-md')).toBeVisible();

      await clickPlaySentence(mobilePage, 2);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 6_000,
        })
        .toBeGreaterThanOrEqual(11.3);

      await clickPlaySentence(mobilePage, 0);
      await expect(getSegmentCard(mobilePage, 0).locator('.blur-md')).toBeVisible();

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 6_000,
        })
        .toBe(true);

      await getSegmentCard(mobilePage, 0).getByRole('button', { name: '核对原文' }).click();
      await expect(getSegmentCard(mobilePage, 0).locator('.blur-md')).toHaveCount(0);
      await expect(getSegmentCard(mobilePage, 0)).toContainText(
        '啊，不好意思，请问企业职工委员会的施耐德先生在哪里？'
      );
    });
  });

  test('T3-03 HörLabor Playback -> Switch to Nicos Weg -> Video Playback -> Switch Back @nicos-weg @r2 @regression', async ({
    browser,
    page,
  }) => {
    await withDesktopPage(browser, page, async (desktopPage) => {
      await gotoFreshApp(desktopPage);
      await waitForListeningReady(desktopPage, 64);
      await selectTrackByTitle(desktopPage, 'Wegbeschreibung im Betriebsrat');

      await clickPlaySentence(desktopPage, 1);
      await expect
        .poll(async () => (await getTrackAudioState(desktopPage, 'goethe_a1_buero'))?.paused)
        .toBe(false);

      await openNicosWeg(desktopPage);
      await expect
        .poll(async () => (await getTrackAudioState(desktopPage, 'goethe_a1_buero'))?.paused)
        .toBe(true);

      await waitForNicosCatalogLoaded(desktopPage);
      await waitForVideoMetadata(desktopPage, 20_000);
      await nicosPlayToggle(desktopPage).click();
      await expect
        .poll(async () => (await getVideoState(desktopPage)).paused, { timeout: 10_000 })
        .toBe(false);

      await listeningNavButton(desktopPage).click();
      await expect(desktopPage.locator('main h2')).toContainText('Wegbeschreibung im Betriebsrat');
      expect((await getAllPlayingTrackAudios(desktopPage)).length).toBe(0);
    });
  });

  test('T3-04 Nicos Weg Mobile Touch + Speed 1.5x + Single-Sentence Play + de_only @nicos-weg @r3', async ({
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

      await nicosSpeedControl(mobilePage, '1.5').click();
      await nicosModeButton(mobilePage, 'de_only').click();

      const cue3 = detail.cues[2] ?? detail.cues[0];
      await nicosCuePlayButtons(mobilePage).nth(detail.cues[2] ? 2 : 0).click();

      expect((await getVideoState(mobilePage)).playbackRate).toBeCloseTo(1.5, 2);
      await expect(nicosCueGerman(nicosCueCards(mobilePage).first())).toBeVisible();
      await expect(nicosCueChinese(nicosCueCards(mobilePage).first())).toBeHidden();

      const waitMs = Math.ceil(((cue3.endTime - cue3.startTime) / 1.5) * 1000) + 5_000;
      await expect
        .poll(async () => (await getVideoState(mobilePage)).paused, { timeout: waitMs })
        .toBe(true);
    });
  });

  test('T3-05 Nicos Weg Level Progression A1 -> A2 -> B1 + Unit Filter + Text Mode Persistence @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);

    await nicosLevelTab(page, 'A1').click();
    await nicosLevelTab(page, 'A2').click();
    await nicosLevelTab(page, 'B1').click();
    await expect(nicosEpisodeCards(page)).toHaveCount(76);

    await nicosUnitFilter(page).selectOption({ index: 1 });
    const filteredCount = await nicosEpisodeCards(page).count();
    expect(filteredCount).toBeGreaterThan(0);
    expect(filteredCount).toBeLessThan(76);

    await nicosModeButton(page, 'blind').click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForNicosCatalogLoaded(page);

    const cue0De = nicosCueGerman(nicosCueCards(page).first());
    const concealed =
      (await cue0De.count()) === 0 ||
      !(await cue0De.isVisible()) ||
      (await cue0De.evaluate((el) => getComputedStyle(el).filter.includes('blur')));
    expect(concealed).toBe(true);
  });

  test('T3-06 Nicos Weg Speed 0.5x + Full-Episode Play + Mode Cycling Mid-Play @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).first().click();
    await waitForVideoMetadata(page, 20_000);

    await nicosSpeedControl(page, '0.5').click();
    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 10_000 })
      .toBe(false);

    await nicosModeButton(page, 'blind').click();
    await page.waitForTimeout(400);
    await nicosModeButton(page, 'de_only').click();
    await page.waitForTimeout(400);
    await nicosModeButton(page, 'bilingual').click();

    const st = await getVideoState(page);
    expect(st.paused).toBe(false);
    expect(st.playbackRate).toBeCloseTo(0.5, 2);
  });

  test('T3-07 Nicos Weg Speed 2.0x + Rapid Single-Sentence Switching @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    const detailPromise = page.waitForResponse((r) => r.url().includes('/data/nicos-weg/episodes/'));
    await nicosEpisodeCards(page).first().click();
    const detail = (await (await detailPromise).json()) as {
      cues: Array<{ startTime: number; endTime: number }>;
    };
    await waitForVideoMetadata(page, 20_000);

    await nicosSpeedControl(page, '2').click();
    await nicosCuePlayButtons(page).nth(Math.min(3, detail.cues.length - 1)).click();
    await page.waitForTimeout(150);
    await nicosCuePlayButtons(page).nth(0).click();
    await page.waitForTimeout(150);
    const targetIdx = Math.min(2, detail.cues.length - 1);
    await nicosCuePlayButtons(page).nth(targetIdx).click();

    const targetCue = detail.cues[targetIdx];
    const waitMs = Math.ceil(((targetCue.endTime - targetCue.startTime) / 2.0) * 1000) + 5_000;
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: waitMs })
      .toBe(true);
    expect((await getVideoState(page)).currentTime).toBeLessThanOrEqual(targetCue.endTime + 0.8);
  });

  test('T3-08 HörLabor Remote Lazy Track + SegmentStrip > 6 + 播此句 + Dictation Mode @regression @r1', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);

    await selectTrackByTitle(
      page,
      'Viele Menschen mit psychischen Erkrankungen werden am Arbeits-Platz diskriminiert'
    );
    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(10, {
      timeout: 15_000,
    });

    await setListeningDisplayMode(page, '听写');
    const firstInput = page.locator('main input[type="text"]').first();
    await firstInput.fill('psychischen');

    if (isMobileViewport(page)) {
      await openMobileDrawer(page);
      const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
      await drawer.getByTitle('跳至第 8 句').click();
      await closeMobileDrawer(page);
      await expect(page.locator('div.lg\\:hidden.fixed.h-14')).toContainText('8/10');
    } else {
      await page.locator('footer').getByTitle('跳至第 8 句').click();
      await expect(page.locator('footer')).toContainText('第 8/10 句');
    }

    await clickPlaySentence(page, 1);
    await expect(firstInput).toHaveValue('psychischen');
    await expect
      .poll(async () => (await getTrackAudioState(page))?.paused, { timeout: 10_000 })
      .toBe(false);
  });

  test('T3-09 HörLabor 单句循环 + 播此句 Cross-Sentence Switch + Starred Filter @regression @r1', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    await toggleListeningLoop(page);
    await getSegmentCard(page, 0).getByTitle('标记为重点难句').click();
    await getSegmentCard(page, 2).getByTitle('标记为重点难句').click();

    await page.locator('main header').getByRole('button', { name: '难句本 (2)' }).click();
    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(2);

    // Filtered list index 1 is S3, index 0 is S1
    await clickPlaySentence(page, 1);
    await expect
      .poll(async () => (await getTrackAudioState(page, 'goethe_a1_buero'))?.currentTime ?? 0, {
        timeout: 8_000,
      })
      .toBeGreaterThanOrEqual(11.3);

    await clickPlaySentence(page, 0);
    await expect
      .poll(async () => (await getTrackAudioState(page, 'goethe_a1_buero'))?.currentTime ?? 0, {
        timeout: 5_000,
      })
      .toBeGreaterThan(0.5);

    // Loop stays active past S1 4.6s end
    await page.waitForTimeout(5_000);
    expect((await getTrackAudioState(page, 'goethe_a1_buero'))?.paused).toBe(false);
  });

  test('T3-10 Nicos Weg HD Toggle + Single-Sentence Play + Speed 1.25x @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    const detailPromise = page.waitForResponse((r) => r.url().includes('/data/nicos-weg/episodes/'));
    await nicosEpisodeCards(page).first().click();
    const detail = (await (await detailPromise).json()) as {
      cues: Array<{ startTime: number; endTime: number }>;
    };
    await waitForVideoMetadata(page, 20_000);

    const sdSrc = (await getVideoState(page)).src;
    await nicosQualityToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).src, { timeout: 10_000 })
      .not.toBe(sdSrc);
    await waitForVideoMetadata(page, 20_000);

    await nicosSpeedControl(page, '1.25').click();
    const cue2 = detail.cues[1] ?? detail.cues[0];
    await nicosCuePlayButtons(page).nth(detail.cues[1] ? 1 : 0).click();

    expect((await getVideoState(page)).playbackRate).toBeCloseTo(1.25, 2);
    const waitMs = Math.ceil(((cue2.endTime - cue2.startTime) / 1.25) * 1000) + 5_000;
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: waitMs })
      .toBe(true);
  });

  test('T3-11 Responsive Resize 1280x800 <-> 390x844 on #/nicos-weg @nicos-weg @r2', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await expect(nicosPageRoot(page)).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('nav button')).toHaveCount(4);
    await expect(page.locator('div.lg\\:hidden.fixed.h-14')).toBeHidden();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
  });

  test('T3-12 Nicos Weg Search + Level Switch + blind Mode + Reload @nicos-weg @r2 @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);

    await nicosLevelTab(page, 'A1').click();
    await nicosSearchInput(page).fill('Hallo');
    await expect(nicosEpisodeCards(page).first()).toContainText(/Hallo/i);
    await nicosSearchInput(page).fill('');

    await nicosLevelTab(page, 'B1').click();
    await nicosEpisodeCards(page).nth(4).click();
    await nicosModeButton(page, 'blind').click();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(nicosPageRoot(page)).toBeVisible({ timeout: 10_000 });
    await expect
      .poll(() => page.evaluate(() => window.location.hash))
      .toBe('#/nicos-weg');
  });

  test('T3-13 HörLabor Custom Import + View Isolation From Nicos Weg @nicos-weg @r2 @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    await aside.getByTitle('导入自定义德语语料').click();
    await page.getByPlaceholder('例如：DW Top-Thema 或教材第 3 课').fill('Custom Isolation Track');
    await page
      .getByPlaceholder('在此粘贴德语听力原文，支持多句连段或每行一句...')
      .fill('Das ist ein benutzerdefinierter Satz.');
    await page.getByRole('button', { name: '生成精听与听写曲目' }).click();

    await openNicosWeg(page);
    await waitForNicosCatalogLoaded(page);
    await nicosSearchInput(page).fill('Custom Isolation Track');
    await expect(nicosEpisodeCards(page)).toHaveCount(0);

    await listeningNavButton(page).click();
    await openTrackLibrary(page);
    await expect(aside.locator('h3', { hasText: 'Custom Isolation Track' })).toBeVisible();
  });

  test('T3-14 Simultaneous Audio/Video Cleanliness + Build & Size Gate @nicos-weg @r4', async ({
    page,
  }) => {
    const errors: string[] = [];
    const badResponses: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('response', (res) => {
      if (res.url().startsWith('http://127.0.0.1:4173/') && res.status() >= 400) {
        badResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await gotoFreshApp(page, '/');
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');
    await clickPlaySentence(page, 0);

    await openNicosWeg(page);
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).first().click();

    expect(errors).toEqual([]);
    expect(badResponses).toEqual([]);

    const trackedFiles = execSync('git ls-files', { cwd: process.cwd(), encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean);
    for (const rel of trackedFiles) {
      const full = path.join(process.cwd(), rel);
      if (fs.existsSync(full)) {
        expect(fs.statSync(full).size).toBeLessThanOrEqual(3 * 1024 * 1024);
      }
    }
  });
});
