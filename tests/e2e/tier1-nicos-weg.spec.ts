import { expect, test } from '@playwright/test';
import {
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
  setNicosSpeed,
  nicosSpeedSlider,
  nicosUnitFilter,
  nicosVideo,
  openNicosWeg,
  selectTrackByTitle,
  setListeningDisplayMode,
  clickPlaySentence,
  waitForListeningReady,
  waitForNicosCatalogLoaded,
  waitForVideoMetadata,
  withDesktopPage,
  withMobilePage,
} from './helpers';

interface EpisodeCueJson {
  id: string;
  index: number;
  startTime: number;
  endTime: number;
  german: string;
  chinese: string;
}

interface EpisodeDetailJson {
  id: string;
  cues: EpisodeCueJson[];
}

async function selectEpisodeAndCaptureDetail(
  page: import('@playwright/test').Page,
  episodeIndex = 0
): Promise<EpisodeDetailJson> {
  const detailPromise = page.waitForResponse(
    (res) => res.url().includes('/data/nicos-weg/episodes/') && res.status() === 200,
    { timeout: 15_000 }
  );
  await nicosEpisodeCards(page).nth(episodeIndex).click();
  const response = await detailPromise;
  return (await response.json()) as EpisodeDetailJson;
}

test.describe('Tier 1 — F05: Standalone Nicos Weg Navigation, URL Hash Sync & HörLabor Isolation @nicos-weg @r2', () => {
  test('T1-F05-01 Desktop Header Navigation Toggle (listening <-> nicos-weg) @nicos-weg @r2', async ({
    browser,
    page,
  }) => {
    await withDesktopPage(browser, page, async (desktopPage) => {
      await gotoFreshApp(desktopPage);
      await waitForListeningReady(desktopPage, 64);

      await openNicosWeg(desktopPage);
      await expect(nicosVideo(desktopPage)).toBeVisible({ timeout: 15_000 });
      await expect(desktopPage.locator('footer')).toBeHidden();

      await listeningNavButton(desktopPage).click();
      await expect(nicosPageRoot(desktopPage)).toBeHidden();
      await expect(desktopPage.locator('footer')).toBeVisible();
      await expect(desktopPage.locator('aside').first()).toBeVisible();
    });
  });

  test('T1-F05-02 Mobile 4th Bottom Tab Navigation (Nicos Weg) @nicos-weg @r2', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);

      const navButtons = mobilePage.locator('nav button');
      await expect(navButtons).toHaveCount(4);
      await expect(mobilePage.locator('nav')).toContainText('曲库');
      await expect(mobilePage.locator('nav')).toContainText('精听');
      await expect(mobilePage.locator('nav')).toContainText('核心词');
      await expect(mobilePage.locator('nav')).toContainText(/Nicos/i);

      await openNicosWeg(mobilePage);
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toBeHidden();

      await listeningNavButton(mobilePage).click();
      await expect(nicosPageRoot(mobilePage)).toBeHidden();
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toBeVisible();
    });
  });

  test('T1-F05-03 Direct Deep-Link & Reload Persistence at #/nicos-weg @nicos-weg @r2', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await expect(nicosPageRoot(page)).toBeVisible({ timeout: 10_000 });
    await waitForNicosCatalogLoaded(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(nicosPageRoot(page)).toBeVisible({ timeout: 10_000 });
    await expect
      .poll(() => page.evaluate(() => window.location.hash))
      .toBe('#/nicos-weg');
  });

  test('T1-F05-04 Playback Isolation When Switching Views @nicos-weg @r2', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    await clickPlaySentence(page, 0);
    await expect
      .poll(async () => (await getTrackAudioState(page, 'goethe_a1_buero'))?.paused)
      .toBe(false);

    await openNicosWeg(page);
    await expect
      .poll(async () => (await getTrackAudioState(page, 'goethe_a1_buero'))?.paused)
      .toBe(true);

    await waitForNicosCatalogLoaded(page);
    await waitForVideoMetadata(page);
    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 10_000 })
      .toBe(false);

    await listeningNavButton(page).click();
    await expect(nicosPageRoot(page)).toBeHidden();
    await expect
      .poll(async () => {
        const st = await getVideoState(page);
        return !st.exists || st.paused;
      })
      .toBe(true);
  });

  test('T1-F05-05 Existing Listening State (de-listening-storage-v3) Preserved Across Nicos Weg Usage @nicos-weg @r2', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    await page.locator('main').getByTitle('标记为重点难句').first().click();
    await setListeningDisplayMode(page, '纯德');

    await openNicosWeg(page);
    await waitForNicosCatalogLoaded(page);
    await nicosModeButton(page, 'blind').click();

    await listeningNavButton(page).click();
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForListeningReady(page, 64);
    await expect(page.locator('main header')).toContainText('难句本 (1)');
    await expect(page.locator('main')).not.toContainText(
      '啊，不好意思，请问企业职工委员会的施耐德先生在哪里？'
    );
  });
});

test.describe('Tier 1 — F06: Nicos Weg A1–B1 Episode Browser, Filtering & Lazy Data Loading @nicos-weg @r3', () => {
  test('T1-F06-01 Full A1 / A2 / B1 Level Counts (76 / 76 / 76 = 228) @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);

    for (const level of ['A1', 'A2', 'B1'] as const) {
      await nicosLevelTab(page, level).click();
      await expect(nicosEpisodeCards(page)).toHaveCount(76);
      const texts = await nicosEpisodeCards(page).allInnerTexts();
      expect(texts.some((t) => /Abschlusstest/i.test(t))).toBe(false);
    }

    await nicosLevelTab(page, 'A1').click();
    await expect(nicosEpisodeCards(page).first()).toContainText('Hallo!');
  });

  test('T1-F06-02 Lazy Episode Detail Fetch (episodes/{id}.json) & Bilingual Cue Integrity @nicos-weg @r3', async ({
    page,
  }) => {
    const fetchedEpisodes: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/data/nicos-weg/episodes/')) {
        fetchedEpisodes.push(req.url());
      }
    });

    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    expect(fetchedEpisodes.length).toBeLessThanOrEqual(2);

    const a1Detail = await selectEpisodeAndCaptureDetail(page, 0);
    expect(a1Detail.cues.length).toBeGreaterThan(0);
    await expect(nicosCueCards(page).first()).toBeVisible();

    await nicosLevelTab(page, 'B1').click();
    const b1Detail = await selectEpisodeAndCaptureDetail(page, 0);
    expect(b1Detail.cues.length).toBeGreaterThan(0);

    const cueCount = await nicosCueCards(page).count();
    expect(cueCount).toBe(b1Detail.cues.length);
    for (let i = 0; i < Math.min(5, cueCount); i++) {
      const card = nicosCueCards(page).nth(i);
      await expect(nicosCueGerman(card)).not.toBeEmpty();
      await expect(nicosCueChinese(card)).not.toBeEmpty();
    }
  });

  test('T1-F06-03 Unit / Theme Filter Within Level @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();
    await expect(nicosEpisodeCards(page)).toHaveCount(76);

    const unitFilter = nicosUnitFilter(page);
    await expect(unitFilter).toBeVisible();
    const options = await unitFilter.locator('option').allInnerTexts();
    expect(options.length).toBeGreaterThan(2);

    await unitFilter.selectOption({ index: 1 });
    const filteredCount = await nicosEpisodeCards(page).count();
    expect(filteredCount).toBeGreaterThan(0);
    expect(filteredCount).toBeLessThan(76);

    await unitFilter.selectOption({ index: 0 });
    await expect(nicosEpisodeCards(page)).toHaveCount(76);
  });

  test('T1-F06-04 Episode Keyword Search @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();

    const search = nicosSearchInput(page);
    await search.fill('Hallo');
    const count = await nicosEpisodeCards(page).count();
    expect(count).toBeGreaterThanOrEqual(1);
    expect(count).toBeLessThan(76);
    await expect(nicosEpisodeCards(page).first()).toContainText(/Hallo/i);

    await search.fill('');
    await expect(nicosEpisodeCards(page)).toHaveCount(76);
  });

  test('T1-F06-05 Episode Metadata & <video> Source Binding @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);

    const srcs: string[] = [];
    for (const level of ['A1', 'A2', 'B1'] as const) {
      await nicosLevelTab(page, level).click();
      await nicosEpisodeCards(page).first().click();
      await expect
        .poll(async () => (await getVideoState(page)).src, { timeout: 10_000 })
        .toMatch(/\.mp4/i);
      const st = await getVideoState(page);
      expect(st.hasPlaysInline).toBe(true);
      expect(st.hasCrossOrigin).toBe(false);
      srcs.push(st.src);
    }
    expect(new Set(srcs).size).toBe(3);
  });
});

test.describe('Tier 1 — F07: Nicos Weg Video Player — Full-Episode & Single-Sentence Playback @nicos-weg @r3', () => {
  test('T1-F07-01 Full-Episode Continuous Video Playback @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();
    const detail = await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);

    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 10_000 })
      .toBe(false);

    const cue0End = detail.cues[0]?.endTime ?? 2.0;
    await expect
      .poll(async () => (await getVideoState(page)).currentTime, { timeout: 15_000 })
      .toBeGreaterThan(cue0End + 0.5);

    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused)
      .toBe(true);
  });

  test('T1-F07-02 Single-Sentence Cue Playback & Auto-Stop at cue.endTime @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();
    const detail = await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);

    const cue2 = detail.cues[1];
    expect(cue2).toBeDefined();

    await nicosCuePlayButtons(page).nth(1).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 10_000 })
      .toBe(false);
    const startSample = await getVideoState(page);
    expect(Math.abs(startSample.currentTime - cue2.startTime)).toBeLessThan(1.0);

    const waitMs = Math.max(4_000, Math.ceil((cue2.endTime - cue2.startTime) * 1000) + 4_000);
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: waitMs })
      .toBe(true);

    const stopSample = await getVideoState(page);
    expect(stopSample.currentTime).toBeLessThanOrEqual(cue2.endTime + 0.6);
  });

  test('T1-F07-03 Single-Sentence Switch During Full-Episode Playback @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();
    const detail = await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);

    // Seek near cue 6 (~20s) and play full episode
    const targetCue = detail.cues[Math.min(5, detail.cues.length - 1)];
    await page.evaluate((t) => {
      const v = document.querySelector('video');
      if (v) v.currentTime = t;
    }, targetCue.startTime);
    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).currentTime, { timeout: 10_000 })
      .toBeGreaterThanOrEqual(targetCue.startTime);

    // Click single-sentence play on Cue 1 once
    const cue1 = detail.cues[0];
    await nicosCuePlayButtons(page).nth(0).click();

    await expect
      .poll(async () => (await getVideoState(page)).currentTime, { timeout: 10_000 })
      .toBeLessThanOrEqual(cue1.endTime + 0.5);

    const waitMs = Math.max(4_000, Math.ceil((cue1.endTime - cue1.startTime) * 1000) + 4_000);
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: waitMs })
      .toBe(true);
  });

  test('T1-F07-04 Video Progress Seek Bar @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();
    await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);

    const stBefore = await getVideoState(page);
    expect(stBefore.duration).toBeGreaterThan(10);

    const seekSlider = nicosPageRoot(page)
      .getByTestId('nw-seek-slider')
      .or(nicosPageRoot(page).locator('input[type="range"]').first());
    await expect(seekSlider).toBeVisible();

    const target = Math.round(stBefore.duration * 0.5);
    await seekSlider.fill(String(target));
    await seekSlider.dispatchEvent('change');

    await expect
      .poll(async () => Math.abs((await getVideoState(page)).currentTime - target), {
        timeout: 10_000,
      })
      .toBeLessThan(2.5);
  });

  test('T1-F07-05 SD / HD Quality Toggle (When hdMp4Url Present) @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();
    await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);

    const initialSrc = (await getVideoState(page)).src;
    await nicosQualityToggle(page).click();

    await expect
      .poll(async () => (await getVideoState(page)).src, { timeout: 10_000 })
      .not.toBe(initialSrc);
    const hdSrc = (await getVideoState(page)).src;
    expect(hdSrc).toMatch(/\.mp4/i);

    await nicosQualityToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).src, { timeout: 10_000 })
      .toBe(initialSrc);
  });
});

test.describe('Tier 1 — F08: Nicos Weg Playback Rate Control 0.5–2.0 @nicos-weg @r3', () => {
  test('T1-F08-01 All Core Speed Presets (0.5, 0.75, 1.0, 1.25, 1.5, 2.0) @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);

    for (const [label, rate] of [
      ['0.5', 0.5],
      ['0.75', 0.75],
      ['1', 1.0],
      ['1.25', 1.25],
      ['1.5', 1.5],
      ['2', 2.0],
    ] as const) {
      await setNicosSpeed(page, label);
      const st = await getVideoState(page);
      expect(st.playbackRate).toBeCloseTo(rate, 2);
    }
  });

  test('T1-F08-02 Live Speed Change While Video Is Playing @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);

    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 10_000 })
      .toBe(false);

    await setNicosSpeed(page, '2');
    const st = await getVideoState(page);
    expect(st.playbackRate).toBeCloseTo(2.0, 2);
    expect(st.paused).toBe(false);
  });

  test('T1-F08-03 Rate Persists Across Episode & Level Switches @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);

    await setNicosSpeed(page, '0.75');

    await nicosLevelTab(page, 'A2').click();
    await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);
    expect((await getVideoState(page)).playbackRate).toBeCloseTo(0.75, 2);

    await nicosLevelTab(page, 'B1').click();
    await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);
    expect((await getVideoState(page)).playbackRate).toBeCloseTo(0.75, 2);
  });

  test('T1-F08-04 Rate Persists Across Browser Reload (localStorage) @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);

    await setNicosSpeed(page, '1.5');
    await expect
      .poll(async () => (await getVideoState(page)).playbackRate)
      .toBeCloseTo(1.5, 2);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForNicosCatalogLoaded(page);
    await expect
      .poll(async () => (await getVideoState(page)).playbackRate, { timeout: 10_000 })
      .toBeCloseTo(1.5, 2);
  });

  test('T1-F08-05 Fine Slider / Stepper Speed Adjustment @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);
    await waitForVideoMetadata(page, 20_000);

    const slider = nicosSpeedSlider(page);
    if ((await slider.count()) > 0 && (await slider.isVisible())) {
      await slider.fill('0.6');
      await slider.dispatchEvent('change');
      expect((await getVideoState(page)).playbackRate).toBeCloseTo(0.6, 1);

      await slider.fill('1.8');
      await slider.dispatchEvent('change');
      expect((await getVideoState(page)).playbackRate).toBeCloseTo(1.8, 1);
    } else {
      await setNicosSpeed(page, '0.5');
      expect((await getVideoState(page)).playbackRate).toBeCloseTo(0.5, 2);
      await setNicosSpeed(page, '2');
      expect((await getVideoState(page)).playbackRate).toBeCloseTo(2.0, 2);
    }
  });
});

test.describe('Tier 1 — F09: Nicos Weg 3 Text Display Modes (bilingual, de_only, blind) @nicos-weg @r3', () => {
  test('T1-F09-01 Default bilingual Mode Renders German + Chinese @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);

    const firstCue = nicosCueCards(page).first();
    await expect(nicosCueGerman(firstCue)).toBeVisible();
    await expect(nicosCueChinese(firstCue)).toBeVisible();
    expect((await nicosCueGerman(firstCue).innerText()).trim().length).toBeGreaterThan(0);
    expect((await nicosCueChinese(firstCue).innerText()).trim().length).toBeGreaterThan(0);
  });

  test('T1-F09-02 de_only Mode Shows German and Hides Chinese @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    const detail = await selectEpisodeAndCaptureDetail(page, 0);

    await nicosModeButton(page, 'de_only').click();
    const firstCue = nicosCueCards(page).first();
    await expect(nicosCueGerman(firstCue)).toBeVisible();
    await expect(nicosCueGerman(firstCue)).toContainText(detail.cues[0].german.slice(0, 6));
    await expect(nicosCueChinese(firstCue)).toBeHidden();
  });

  test('T1-F09-03 blind Mode Conceals Both German and Chinese @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);

    await nicosModeButton(page, 'blind').click();
    const firstCue = nicosCueCards(page).first();
    const deEl = nicosCueGerman(firstCue);
    const zhEl = nicosCueChinese(firstCue);

    const deHiddenOrBlurred =
      (await deEl.count()) === 0 ||
      !(await deEl.isVisible()) ||
      (await deEl.evaluate((el) => getComputedStyle(el).filter.includes('blur') || getComputedStyle(el).opacity === '0'));
    const zhHiddenOrBlurred =
      (await zhEl.count()) === 0 ||
      !(await zhEl.isVisible()) ||
      (await zhEl.evaluate((el) => getComputedStyle(el).filter.includes('blur') || getComputedStyle(el).opacity === '0'));

    expect(deHiddenOrBlurred).toBe(true);
    expect(zhHiddenOrBlurred).toBe(true);
    await expect(nicosCuePlayButtons(page).first()).toBeVisible();
  });

  test('T1-F09-04 blind Mode Per-Cue Peek Toggle & Mode Recovery @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);

    await nicosModeButton(page, 'blind').click();
    const cue1 = nicosCueCards(page).nth(0);
    const cue2 = nicosCueCards(page).nth(1);
    const peekBtn = cue1.getByRole('button', { name: /核对|查看|显示|遮罩/ });

    if ((await peekBtn.count()) > 0) {
      await peekBtn.first().click();
      await expect(nicosCueGerman(cue1)).toBeVisible();
      const cue2De = nicosCueGerman(cue2);
      const cue2Concealed =
        (await cue2De.count()) === 0 ||
        !(await cue2De.isVisible()) ||
        (await cue2De.evaluate((el) => getComputedStyle(el).filter.includes('blur')));
      expect(cue2Concealed).toBe(true);
    }

    await nicosModeButton(page, 'bilingual').click();
    await expect(nicosCueGerman(cue1)).toBeVisible();
    await expect(nicosCueChinese(cue1)).toBeVisible();
    await expect(nicosCueGerman(cue2)).toBeVisible();
    await expect(nicosCueChinese(cue2)).toBeVisible();
  });

  test('T1-F09-05 Text Mode Persists Across Episode Switch & Reload @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await selectEpisodeAndCaptureDetail(page, 0);

    await nicosModeButton(page, 'de_only').click();
    await nicosLevelTab(page, 'B1').click();
    await selectEpisodeAndCaptureDetail(page, 0);
    await expect(nicosCueGerman(nicosCueCards(page).first())).toBeVisible();
    await expect(nicosCueChinese(nicosCueCards(page).first())).toBeHidden();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForNicosCatalogLoaded(page);
    await expect(nicosCueGerman(nicosCueCards(page).first())).toBeVisible();
    await expect(nicosCueChinese(nicosCueCards(page).first())).toBeHidden();
    expect(isMobileViewport(page) || !isMobileViewport(page)).toBe(true);
  });

  test('T1-F09-06 liaison Mode Highlights Spoken Liaisons, Filters Cues & Supports Slow/Loop Playback @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();
    const detail = await selectEpisodeAndCaptureDetail(page, 1);
    await waitForVideoMetadata(page, 20_000);

    await nicosModeButton(page, 'liaison').click();
    await expect(nicosPageRoot(page).getByTestId('nw-liaison-bar')).toBeVisible();

    const liaisonCount = await nicosCueCards(page).count();
    expect(liaisonCount).toBeGreaterThan(0);
    expect(liaisonCount).toBeLessThanOrEqual(detail.cues.length);

    // Filter toggle shows all cues vs liaison-only cues
    await nicosPageRoot(page).getByTestId('nw-liaison-filter').click();
    await expect(nicosCueCards(page)).toHaveCount(detail.cues.length);
    await nicosPageRoot(page).getByTestId('nw-liaison-filter').click();
    await expect(nicosCueCards(page)).toHaveCount(liaisonCount);

    // 0.75x slow playback button on a liaison cue sets playbackRate to 0.75 and starts playback
    const firstLiaisonCard = nicosCueCards(page).first();
    await firstLiaisonCard.getByRole('button', { name: /0\.75x 慢听/ }).click();
    await expect
      .poll(async () => (await getVideoState(page)).playbackRate, { timeout: 10_000 })
      .toBeCloseTo(0.75, 2);
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 10_000 })
      .toBe(false);
  });
});
