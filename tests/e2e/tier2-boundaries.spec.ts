import { expect, test } from '@playwright/test';
import {
  clickPlaySentence,
  closeMobileDrawer,
  getAllPlayingTrackAudios,
  getTrackAudioState,
  getVideoState,
  getVisibleNextButton,
  getVisiblePlayPauseButton,
  getVisiblePrevButton,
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
  nicosSearchInput,
  setNicosSpeed,
  nicosSpeedSlider,
  nicosVideo,
  openMobileDrawer,
  openNicosWeg,
  openTrackLibrary,
  openVocabPane,
  selectTrackByTitle,
  setListeningDisplayMode,
  throttleAudioRangeRequests,
  toggleListeningLoop,
  waitForListeningReady,
  waitForNicosCatalogLoaded,
  waitForVideoMetadata,
  withDesktopPage,
  withMobilePage,
} from './helpers';

test.describe('Tier 2 — F01 Boundaries @regression', () => {
  test('T2-F01-01 Zero-Match Search & Special German Umlaut Search @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    const searchInput = aside.getByPlaceholder('搜标题、考点、来源…');
    const trackCards = aside.locator('div.flex-1.overflow-y-auto > button');

    await searchInput.fill('xyz_no_match_999');
    await expect(aside.getByText('当前筛选条件下暂无匹配曲目')).toBeVisible();
    await aside.getByRole('button', { name: '重置所有筛选' }).click();
    await expect(trackCards).toHaveCount(64);

    await searchInput.fill('Büro');
    const umlautCount = await trackCards.count();
    expect(umlautCount).toBeGreaterThanOrEqual(1);
  });

  test('T2-F01-02 Multi-Filter Intersection Zero Results & Simultaneous Reset @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    const trackCards = aside.locator('div.flex-1.overflow-y-auto > button');

    await aside.getByRole('button', { name: /^A1\s+\d+$/ }).click();
    await aside.getByRole('button', { name: /播客电台/ }).click();
    await aside.getByRole('button', { name: '只看未学' }).click();

    await expect(aside.getByText('当前筛选条件下暂无匹配曲目')).toBeVisible();
    await aside.getByRole('button', { name: '重置所有筛选' }).click();
    await expect(trackCards).toHaveCount(64);
  });

  test('T2-F01-03 Empty/Whitespace Custom Import Validation & Escape Close @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    const trackCards = aside.locator('div.flex-1.overflow-y-auto > button');

    await aside.getByTitle('导入自定义德语语料').click();
    await page.getByPlaceholder('例如：DW Top-Thema 或教材第 3 课').fill('   ');
    await page.getByPlaceholder('在此粘贴德语听力原文，支持多句连段或每行一句...').fill('   ');
    await page.getByRole('button', { name: '生成精听与听写曲目' }).click();

    await expect(page.getByText('导入自定义德语听力语料')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('导入自定义德语听力语料')).toBeHidden();
    await expect(trackCards).toHaveCount(64);
  });

  test('T2-F01-04 Remote catalog.json Network Failure Graceful Degradation @regression', async ({
    page,
  }) => {
    await page.route('**/data/catalog.json*', (route) => route.abort());
    await gotoFreshApp(page);
    await waitForListeningReady(page, 40);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    await expect(aside.locator('div.flex-1.overflow-y-auto > button')).toHaveCount(40);
    if (isMobileViewport(page)) {
      await page.locator('nav').getByRole('button', { name: /精听/ }).click();
    }
    await expect(page.locator('main h2')).toBeVisible();
  });

  test('T2-F01-05 Lazy Remote 10-Segment Track Async Hydration @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);

    await selectTrackByTitle(
      page,
      'Viele Menschen mit psychischen Erkrankungen werden am Arbeits-Platz diskriminiert'
    );
    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(10, {
      timeout: 15_000,
    });
  });
});

test.describe('Tier 2 — F02 Boundaries @regression', () => {
  test('T2-F02-01 Dictation ASCII Umlaut Normalization & Case-Only Mismatch @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Im Kaufhaus: Beratung beim Pulloverkauf');
    await setListeningDisplayMode(page, '听写');

    // Blank matching "natürlich" (contains ü)
    const inputs = page.locator('main input[type="text"]');
    const count = await inputs.count();
    let targetIdx = -1;
    for (let i = 0; i < count; i++) {
      const ph = await inputs.nth(i).getAttribute('placeholder');
      if (ph === '_'.repeat('natürlich'.length)) {
        targetIdx = i;
        break;
      }
    }
    expect(targetIdx).toBeGreaterThanOrEqual(0);

    await inputs.nth(targetIdx).fill('Natuerlich');
    await expect(page.locator('main')).toContainText('拼写正确 · 注意大小写');

    await inputs.nth(targetIdx).fill('natuerlich');
    const wrapper = inputs.nth(targetIdx).locator('xpath=..');
    await expect(wrapper.locator('svg.text-emerald-600')).toBeVisible();
  });

  test('T2-F02-02 Unindexed Word Lookup Missing Banner Notice @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    await aside.getByTitle('导入自定义德语语料').click();
    await page.getByPlaceholder('例如：DW Top-Thema 或教材第 3 课').fill('Missing Word Test');
    await page
      .getByPlaceholder('在此粘贴德语听力原文，支持多句连段或每行一句...')
      .fill('Donaudampfschifffahrtsgesellschaftskapitän fährt schnell.');
    await page.getByRole('button', { name: '生成精听与听写曲目' }).click();

    if (isMobileViewport(page)) {
      await page.locator('nav').getByRole('button', { name: /精听/ }).click();
    }
    await page.locator('main header').getByRole('button', { name: /点词查音/ }).click();
    await page
      .locator('main p span', { hasText: 'Donaudampfschifffahrtsgesellschaftskapitän' })
      .first()
      .click();

    await expect(page.locator('main')).toContainText('暂未入库', { timeout: 5_000 });
  });

  test('T2-F02-03 Toggling 难句本 When 0 Starred Sentences @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    const starFilterBtn = page.locator('main header').getByRole('button', { name: '难句本 (0)' });
    await starFilterBtn.click();
    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(0);

    await starFilterBtn.click();
    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(3);
  });

  test('T2-F02-04 VocabPanel Anki Export Disabled When Saved Tab Empty @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openVocabPane(page);

    const vocabAside = page.locator('aside').nth(1);
    await vocabAside.getByRole('button', { name: '生词本 (0)' }).click();
    await expect(vocabAside.getByRole('button', { name: '复制 TSV' })).toBeDisabled();
    await expect(vocabAside.getByRole('button', { name: '下载 .tsv' })).toBeDisabled();
  });

  test('T2-F02-05 clearTrackDictation Resets Only Active Track Score @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Im Kaufhaus: Beratung beim Pulloverkauf');
    await setListeningDisplayMode(page, '听写');

    await page.locator('main input[type="text"]').first().fill('Entschuldigung');
    await expect(page.locator('main header')).toContainText('1/');

    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');
    await page.locator('main input[type="text"]').first().fill('Verzeihung');
    await expect(page.locator('main header')).toContainText('1/10');

    await page.locator('main header').getByTitle('清空本篇听写记录').click();
    await page.locator('main header').getByTitle('清空本篇听写记录').click();
    await expect(page.locator('main header')).toContainText('0/10');
    await expect(page.locator('main input[type="text"]').first()).toHaveValue('');

    await selectTrackByTitle(page, 'Im Kaufhaus: Beratung beim Pulloverkauf');
    await expect(page.locator('main header')).toContainText('1/');
  });
});

test.describe('Tier 2 — F03 Boundaries @regression', () => {
  test('T2-F03-01 Prev/Next Disabled Boundaries at First & Last Sentence @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    await expect(getVisiblePrevButton(page)).toBeDisabled();
    await expect(getVisibleNextButton(page)).toBeEnabled();

    await getVisibleNextButton(page).click();
    await getVisibleNextButton(page).click();
    await expect(getVisibleNextButton(page)).toBeDisabled();
    await expect(getVisiblePrevButton(page)).toBeEnabled();
  });

  test('T2-F03-02 SegmentStrip Dense Threshold (3 vs 10 Segments) @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);

    // 3-segment track
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');
    if (isMobileViewport(page)) {
      await openMobileDrawer(page);
      const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
      await expect(drawer.locator('button[title^="跳至第 "]')).toHaveCount(3);
      await closeMobileDrawer(page);
    } else {
      await expect(page.locator('footer button[title^="跳至第 "]')).toHaveCount(3);
    }

    // 10-segment remote track
    await selectTrackByTitle(
      page,
      'Viele Menschen mit psychischen Erkrankungen werden am Arbeits-Platz diskriminiert'
    );
    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(10, {
      timeout: 15_000,
    });

    if (isMobileViewport(page)) {
      await openMobileDrawer(page);
      const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
      await expect(drawer.locator('button[title^="跳至第 "]')).toHaveCount(10);
      await drawer.getByTitle('跳至第 10 句').click();
      await closeMobileDrawer(page);
      await expect(page.locator('div.lg\\:hidden.fixed.h-14')).toContainText('10/10');
    } else {
      await expect(page.locator('footer button[title^="跳至第 "]')).toHaveCount(10);
      await page.locator('footer').getByTitle('跳至第 10 句').click();
      await expect(page.locator('footer')).toContainText('第 10/10 句');
    }
  });

  test('T2-F03-03 Keyboard Shortcuts Suppressed Inside Search & Dictation Inputs @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);

    await openTrackLibrary(page);
    const searchInput = page.locator('aside').first().getByPlaceholder('搜标题、考点、来源…');
    await searchInput.click();
    await page.keyboard.type('a 1l');
    await expect(searchInput).toHaveValue('a 1l');
    await searchInput.fill('');

    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');
    await setListeningDisplayMode(page, '听写');
    const clozeInput = page.locator('main input[type="text"]').first();
    await clozeInput.click();
    await page.keyboard.type('1l ');
    await expect(clozeInput).toHaveValue('1l ');
    expect(await getAllPlayingTrackAudios(page)).toHaveLength(0);
  });

  test('T2-F03-04 Mobile Drawer Swipe-Down Touch & Escape Close @regression', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await openMobileDrawer(mobilePage);
      const drawer = mobilePage.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
      await expect(drawer).toBeVisible();

      await drawer.evaluate((el) => {
        const startTouch = new Touch({
          identifier: 1,
          target: el,
          clientX: 180,
          clientY: 200,
        });
        const endTouch = new Touch({
          identifier: 1,
          target: el,
          clientX: 180,
          clientY: 320,
        });
        el.dispatchEvent(new TouchEvent('touchstart', { touches: [startTouch], bubbles: true }));
        el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [endTouch], bubbles: true }));
      });
      await expect(drawer).toBeHidden();

      await openMobileDrawer(mobilePage);
      await expect(drawer).toBeVisible();
      await mobilePage.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
    });
  });

  test('T2-F03-05 TTS-Only Custom Track Hides Range Slider & Avoids Media Errors @regression', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    await aside.getByTitle('导入自定义德语语料').click();
    await page.getByPlaceholder('例如：DW Top-Thema 或教材第 3 课').fill('TTS Only Track');
    await page
      .getByPlaceholder('在此粘贴德语听力原文，支持多句连段或每行一句...')
      .fill('Hallo Welt. Wie geht es dir?');
    await page.getByRole('button', { name: '生成精听与听写曲目' }).click();

    await expect(page.locator('main header')).toContainText('TTS 驱动');
    if (isMobileViewport(page)) {
      await openMobileDrawer(page);
      const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
      await expect(drawer).toContainText('TTS 逐句');
      await expect(drawer.locator('input[type="range"]')).toHaveCount(0);
      await closeMobileDrawer(page);
    } else {
      await expect(page.locator('footer')).toContainText('TTS 逐句驱动');
      await expect(page.locator('footer input[type="range"]')).toHaveCount(0);
    }

    await getVisiblePlayPauseButton(page).click();
    await page.waitForTimeout(300);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('Tier 2 — F04 Boundaries @r1', () => {
  test('T2-F04-01 Zero-Delta Re-Click on S1 播此句 at 00:00 @r1', async ({ browser, page }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      // Play S1 and let it finish & reset to 0.0s
      await clickPlaySentence(mobilePage, 0);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 7_000,
        })
        .toBe(true);
      const resetState = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(resetState?.currentTime ?? 0).toBeLessThan(0.2);

      // Zero-delta re-click at ~0.0s
      await clickPlaySentence(mobilePage, 0);
      await expect(mobilePage.locator('div.lg\\:hidden').getByRole('button', { name: '暂停' })).toBeVisible({
        timeout: 500,
      });

      await mobilePage.waitForTimeout(1600);
      const mid = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(mid?.paused).toBe(false);
      expect(mid?.currentTime ?? 0).toBeGreaterThan(0.8);

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 6_000,
        })
        .toBe(true);
    });
  });

  test('T2-F04-02 Rapid Multi-Sentence Taps (S3 -> S1 -> S2 -> S1 at 120ms Intervals) @r1', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await clickPlaySentence(mobilePage, 2);
      await mobilePage.waitForTimeout(120);
      await clickPlaySentence(mobilePage, 0);
      await mobilePage.waitForTimeout(120);
      await clickPlaySentence(mobilePage, 1);
      await mobilePage.waitForTimeout(120);
      await clickPlaySentence(mobilePage, 0);

      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('1/3');
      await mobilePage.waitForTimeout(1800);
      const st = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(st?.paused).toBe(false);
      expect(st?.currentTime ?? 0).toBeGreaterThan(0.6);
      expect(st?.currentTime ?? 0).toBeLessThan(4.6);

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 6_000,
        })
        .toBe(true);
    });
  });

  test('T2-F04-03 Heavy Mobile Network Range Latency (700ms HTTP 206 Delay) @r1', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await throttleAudioRangeRequests(mobilePage, '**/audio/tracks/goethe_a1_buero.mp3*', 700, 0);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await clickPlaySentence(mobilePage, 2);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 10_000,
        })
        .toBeGreaterThanOrEqual(11.4);

      await clickPlaySentence(mobilePage, 0);
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('1/3', {
        timeout: 500,
      });

      await mobilePage.waitForTimeout(2800);
      const st = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(st?.paused).toBe(false);
      expect(st?.currentTime ?? 0).toBeGreaterThan(0.8);
      expect(st?.currentTime ?? 0).toBeLessThan(4.6);

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 7_000,
        })
        .toBe(true);
    });
  });

  test('T2-F04-04 Pre-Metadata First Tap (readyState === 0) on Mobile @r1', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await throttleAudioRangeRequests(
        mobilePage,
        '**/audio/tracks/goethe_a1_buero.mp3*',
        500,
        600
      );
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      // Tap S2 immediately before metadata settles
      await clickPlaySentence(mobilePage, 1);
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('2/3');

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 10_000,
        })
        .toBeGreaterThanOrEqual(4.6);

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 10_000,
        })
        .toBe(true);
    });
  });

  test('T2-F04-05 播此句 Under 单句循环 & Remote Hydration Does Not Tear Down Audio @r1', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await toggleListeningLoop(mobilePage);
      await clickPlaySentence(mobilePage, 0);

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 7_000,
        })
        .toBeGreaterThan(3.5);

      // Wait across 4.6s loop boundary: should keep playing and wrap back near 0.0s
      await mobilePage.waitForTimeout(1800);
      const loopedState = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(loopedState?.paused).toBe(false);
      expect(loopedState?.currentTime ?? 99).toBeLessThan(3.0);

      // Disable loop and verify clean stop at ~4.6s
      await toggleListeningLoop(mobilePage);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 7_000,
        })
        .toBe(true);
    });
  });
});

test.describe('Tier 2 — F05 Boundaries @nicos-weg @r2', () => {
  test('T2-F05-01 Invalid/Unknown Hash Falls Back Safely to Listening View @nicos-weg @r2', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/unknown-route-xyz');
    await waitForListeningReady(page, 64);
    await expect(nicosPageRoot(page)).toBeHidden();
    await expect(page.locator('main h2')).toBeVisible();
  });

  test('T2-F05-02 Rapid 10x View Toggling on Mobile Without Overflow or Duplicate Video @nicos-weg @r2', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);

      for (let i = 0; i < 5; i++) {
        await openNicosWeg(mobilePage);
        await listeningNavButton(mobilePage).click();
        await expect(nicosPageRoot(mobilePage)).toBeHidden();
      }

      await openNicosWeg(mobilePage);
      await expect(mobilePage.locator('video')).toHaveCount(1);
      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    });
  });

  test('T2-F05-03 Browser Back / Forward Navigation Syncs Hash and View @nicos-weg @r2', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/');
    await waitForListeningReady(page, 64);

    await openNicosWeg(page);
    await expect(nicosPageRoot(page)).toBeVisible();

    await page.goBack();
    await expect(nicosPageRoot(page)).toBeHidden();

    await page.goForward();
    await expect(nicosPageRoot(page)).toBeVisible();
  });

  test('T2-F05-04 Collapsing Sidebar & VocabPanel Then Switching Views Recovers Cleanly @nicos-weg @r2', async ({
    browser,
    page,
  }) => {
    await withDesktopPage(browser, page, async (desktopPage) => {
      await gotoFreshApp(desktopPage);
      await waitForListeningReady(desktopPage, 64);

      await desktopPage.getByTitle('收起曲库侧栏').click();
      await desktopPage.getByTitle('收起生词抽屉').click();
      await expect(desktopPage.locator('aside').first()).toBeHidden();

      await openNicosWeg(desktopPage);
      await listeningNavButton(desktopPage).click();
      await expect(desktopPage.locator('main h2')).toBeVisible();
      await desktopPage.getByTitle('展开曲库侧栏').click();
      await expect(desktopPage.locator('aside').first()).toBeVisible();
    });
  });

  test('T2-F05-05 Narrow (320x568) & Landscape (844x390) Mobile Viewports Have Zero Overflow @nicos-weg @r2', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
    });
    const narrowPage = await ctx.newPage();
    try {
      await narrowPage.goto('/#/nicos-weg', { waitUntil: 'domcontentloaded' });
      await expect(nicosPageRoot(narrowPage)).toBeVisible({ timeout: 10_000 });
      const overflowPortrait = await narrowPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflowPortrait).toBe(false);

      await narrowPage.setViewportSize({ width: 844, height: 390 });
      const overflowLandscape = await narrowPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflowLandscape).toBe(false);
    } finally {
      await ctx.close();
    }
  });
});

test.describe('Tier 2 — F06 Boundaries @nicos-weg @r3', () => {
  test('T2-F06-01 Non-Matching Search Shows Empty State & Reset Restores Episodes @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();

    await nicosSearchInput(page).fill('nonexistent_episode_xyz');
    await expect(nicosEpisodeCards(page)).toHaveCount(0);
    await nicosSearchInput(page).fill('');
    await expect(nicosEpisodeCards(page)).toHaveCount(76);
  });

  test('T2-F06-02 Rapid Episode Switching Cancels Stale Fetch Overwrite @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();

    const firstTitle = (await nicosEpisodeCards(page).nth(0).innerText()).split('\n')[0];
    const thirdTitle = (await nicosEpisodeCards(page).nth(2).innerText()).split('\n')[0];

    await page.route('**/data/nicos-weg/episodes/*', async (route) => {
      if (route.request().url().includes(firstTitle.toLowerCase().slice(0, 4))) {
        await new Promise((r) => setTimeout(r, 800));
      }
      await route.continue();
    });

    await nicosEpisodeCards(page).nth(0).click();
    await nicosEpisodeCards(page).nth(1).click();
    await nicosEpisodeCards(page).nth(2).click();

    await expect(nicosPageRoot(page)).toContainText(thirdTitle, { timeout: 10_000 });
  });

  test('T2-F06-03 Episode JSON Fetch HTTP 500 Surfaces Graceful Error Notice @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosLevelTab(page, 'A1').click();

    await page.route('**/data/nicos-weg/episodes/*', (route) =>
      route.fulfill({ status: 500, body: 'Server Error' })
    );

    await nicosEpisodeCards(page).nth(1).click();
    await expect(nicosPageRoot(page)).toContainText(/加载失败|重试|error|失败/i, { timeout: 10_000 });
  });

  test('T2-F06-04 Short vs Long Cue List Integrity (A1 Ep1 vs B1 Ep1) @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);

    await nicosLevelTab(page, 'A1').click();
    await nicosEpisodeCards(page).first().click();
    await expect(nicosCueCards(page).first()).toBeVisible({ timeout: 10_000 });
    const a1Count = await nicosCueCards(page).count();
    expect(a1Count).toBeGreaterThan(5);

    await nicosLevelTab(page, 'B1').click();
    await nicosEpisodeCards(page).first().click();
    await expect
      .poll(async () => nicosCueCards(page).count(), { timeout: 10_000 })
      .toBeGreaterThan(a1Count);
  });

  test('T2-F06-05 Exclusion of 3 Text-Only Abschlusstest Items Across Catalog @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);

    for (const level of ['A1', 'A2', 'B1'] as const) {
      await nicosLevelTab(page, level).click();
      await nicosSearchInput(page).fill('Abschlusstest');
      await expect(nicosEpisodeCards(page)).toHaveCount(0);
      await nicosSearchInput(page).fill('');
    }
  });
});

test.describe('Tier 2 — F07 Boundaries @nicos-weg @r3', () => {
  test('T2-F07-01 Zero-Delta Single-Sentence Re-Click on Cue 1 @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    const detailPromise = page.waitForResponse((r) => r.url().includes('/data/nicos-weg/episodes/'));
    await nicosEpisodeCards(page).first().click();
    const detail = (await (await detailPromise).json()) as {
      cues: Array<{ startTime: number; endTime: number }>;
    };
    await waitForVideoMetadata(page, 20_000);

    const cue1 = detail.cues[0];
    await nicosCuePlayButtons(page).nth(0).click();
    const waitMs = Math.max(4_000, Math.ceil((cue1.endTime - cue1.startTime) * 1000) + 4_000);
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: waitMs })
      .toBe(true);

    // Re-click Cue 1 again
    await nicosCuePlayButtons(page).nth(0).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 5_000 })
      .toBe(false);
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: waitMs })
      .toBe(true);
  });

  test('T2-F07-02 Rapid Cross-Cue Clicks (Cue 5 -> Cue 2 -> Cue 8 -> Cue 1) @nicos-weg @r3', async ({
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

    await nicosCuePlayButtons(page).nth(4).click();
    await page.waitForTimeout(150);
    await nicosCuePlayButtons(page).nth(1).click();
    await page.waitForTimeout(150);
    await nicosCuePlayButtons(page).nth(Math.min(7, detail.cues.length - 1)).click();
    await page.waitForTimeout(150);
    await nicosCuePlayButtons(page).nth(0).click();

    const cue1 = detail.cues[0];
    const waitMs = Math.max(4_000, Math.ceil((cue1.endTime - cue1.startTime) * 1000) + 4_000);
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: waitMs })
      .toBe(true);
    expect((await getVideoState(page)).currentTime).toBeLessThanOrEqual(cue1.endTime + 0.6);
  });

  test('T2-F07-03 Final Cue Single-Sentence Playback Stops Cleanly @nicos-weg @r3', async ({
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

    const lastIdx = detail.cues.length - 1;
    const lastCue = detail.cues[lastIdx];
    await nicosCuePlayButtons(page).nth(lastIdx).click();

    const waitMs = Math.max(5_000, Math.ceil((lastCue.endTime - lastCue.startTime) * 1000) + 5_000);
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: waitMs })
      .toBe(true);
  });

  test('T2-F07-04 Switching Episode Mid-Playback Stops Previous Video Cleanly @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).nth(0).click();
    await waitForVideoMetadata(page, 20_000);

    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 10_000 })
      .toBe(false);
    const oldSrc = (await getVideoState(page)).src;

    await nicosEpisodeCards(page).nth(1).click();
    await expect
      .poll(async () => (await getVideoState(page)).src, { timeout: 10_000 })
      .not.toBe(oldSrc);
    expect((await getVideoState(page)).paused).toBe(true);
  });

  test('T2-F07-05 Video Stream 404/Abort Surfaces Playback Error Without Infinite Spinner @nicos-weg @r3', async ({
    page,
  }) => {
    await page.route('**/*.mp4*', (route) => route.abort());
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).first().click();

    await expect(nicosVideo(page)).toBeVisible();
    await nicosPlayToggle(page).click();
    await expect(nicosPageRoot(page)).toContainText(/失败|无法播放|加载|重试|error/i, {
      timeout: 15_000,
    });
  });
});

test.describe('Tier 2 — F08 Boundaries @nicos-weg @r3', () => {
  test('T2-F08-01 Minimum Speed 0.5x Enforces Accurate Cue EndTime Stop @nicos-weg @r3', async ({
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

    await setNicosSpeed(page, '0.5');
    expect((await getVideoState(page)).playbackRate).toBeCloseTo(0.5, 2);

    const cue = detail.cues[0];
    await nicosCuePlayButtons(page).nth(0).click();
    const expectedMs = Math.ceil(((cue.endTime - cue.startTime) / 0.5) * 1000) + 5_000;
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: expectedMs })
      .toBe(true);
  });

  test('T2-F08-02 Maximum Speed 2.0x Does Not Overshoot Cue EndTime @nicos-weg @r3', async ({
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

    await setNicosSpeed(page, '2');
    expect((await getVideoState(page)).playbackRate).toBeCloseTo(2.0, 2);

    const cue = detail.cues[1] ?? detail.cues[0];
    await nicosCuePlayButtons(page).nth(detail.cues[1] ? 1 : 0).click();
    const expectedMs = Math.ceil(((cue.endTime - cue.startTime) / 2.0) * 1000) + 4_000;
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: expectedMs })
      .toBe(true);
    expect((await getVideoState(page)).currentTime).toBeLessThanOrEqual(cue.endTime + 0.8);
  });

  test('T2-F08-03 Re-Clicking Active Speed Preset Is Idempotent Mid-Play @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).first().click();
    await waitForVideoMetadata(page, 20_000);

    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).paused, { timeout: 10_000 })
      .toBe(false);

    await setNicosSpeed(page, '1');
    const st = await getVideoState(page);
    expect(st.paused).toBe(false);
    expect(st.playbackRate).toBeCloseTo(1.0, 2);
  });

  test('T2-F08-04 Out-of-Bounds Rate Clamped to [0.5, 2.0] @nicos-weg @r3', async ({ page }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).first().click();
    await waitForVideoMetadata(page, 20_000);

    const slider = nicosSpeedSlider(page);
    if ((await slider.count()) > 0 && (await slider.isVisible())) {
      await slider.evaluate((el: HTMLInputElement) => {
        el.value = '0.1';
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect((await getVideoState(page)).playbackRate).toBeGreaterThanOrEqual(0.5);

      await slider.evaluate((el: HTMLInputElement) => {
        el.value = '5.0';
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect((await getVideoState(page)).playbackRate).toBeLessThanOrEqual(2.0);
    } else {
      await setNicosSpeed(page, '0.5');
      expect((await getVideoState(page)).playbackRate).toBe(0.5);
      await setNicosSpeed(page, '2');
      expect((await getVideoState(page)).playbackRate).toBe(2.0);
    }
  });

  test('T2-F08-05 Corrupted nicos-weg-storage-v1 Recovers Cleanly to 1.0x @nicos-weg @r3', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'nicos-weg-storage-v1',
        JSON.stringify({ state: { playbackRate: 99, textMode: 'invalid' }, version: 0 })
      );
    });
    await page.goto('/#/nicos-weg', { waitUntil: 'domcontentloaded' });
    await waitForNicosCatalogLoaded(page);
    const st = await getVideoState(page);
    expect(st.playbackRate).toBeGreaterThanOrEqual(0.5);
    expect(st.playbackRate).toBeLessThanOrEqual(2.0);
  });
});

test.describe('Tier 2 — F09 Boundaries @nicos-weg @r3', () => {
  test('T2-F09-01 Switching Text Modes Mid-Play Does Not Pause or Reset Video @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).first().click();
    await waitForVideoMetadata(page, 20_000);

    await nicosPlayToggle(page).click();
    await expect
      .poll(async () => (await getVideoState(page)).currentTime, { timeout: 10_000 })
      .toBeGreaterThan(0.5);

    const beforeT = (await getVideoState(page)).currentTime;
    await nicosModeButton(page, 'de_only').click();
    await nicosModeButton(page, 'blind').click();
    await nicosModeButton(page, 'bilingual').click();

    const afterState = await getVideoState(page);
    expect(afterState.paused).toBe(false);
    expect(afterState.currentTime).toBeGreaterThanOrEqual(beforeT);
  });

  test('T2-F09-02 blind Conceals German & Chinese; de_only Shows German Without Chinese @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).first().click();
    await expect(nicosCueCards(page).first()).toBeVisible({ timeout: 10_000 });

    await nicosModeButton(page, 'de_only').click();
    const cue0 = nicosCueCards(page).first();
    await expect(nicosCueGerman(cue0)).toBeVisible();
    await expect(nicosCueChinese(cue0)).toBeHidden();

    await nicosModeButton(page, 'blind').click();
    const deHiddenOrBlurred =
      !(await nicosCueGerman(cue0).isVisible()) ||
      (await nicosCueGerman(cue0).evaluate((el) => getComputedStyle(el).filter.includes('blur')));
    const zhHiddenOrBlurred =
      !(await nicosCueChinese(cue0).isVisible()) ||
      (await nicosCueChinese(cue0).evaluate((el) => getComputedStyle(el).filter.includes('blur')));
    expect(deHiddenOrBlurred).toBe(true);
    expect(zhHiddenOrBlurred).toBe(true);
  });

  test('T2-F09-03 Switching Episodes in blind Mode Resets Per-Cue Peek State @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).nth(0).click();
    await expect(nicosCueCards(page).first()).toBeVisible({ timeout: 10_000 });

    await nicosModeButton(page, 'blind').click();
    const peekBtn = nicosCueCards(page).first().getByRole('button', { name: /核对|查看|显示/ });
    if ((await peekBtn.count()) > 0) {
      await peekBtn.first().click();
    }

    await nicosEpisodeCards(page).nth(1).click();
    await expect(nicosCueCards(page).first()).toBeVisible({ timeout: 10_000 });
    const nextEpDe = nicosCueGerman(nicosCueCards(page).first());
    const concealed =
      (await nextEpDe.count()) === 0 ||
      !(await nextEpDe.isVisible()) ||
      (await nextEpDe.evaluate((el) => getComputedStyle(el).filter.includes('blur')));
    expect(concealed).toBe(true);
  });

  test('T2-F09-04 Mobile 390x844 Text Mode Controls Fit Without Truncation or Video Overlap @nicos-weg @r3', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage, '/#/nicos-weg');
      await waitForNicosCatalogLoaded(mobilePage);

      for (const mode of ['bilingual', 'de_only', 'blind'] as const) {
        await expect(nicosModeButton(mobilePage, mode)).toBeVisible();
      }
      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    });
  });

  test('T2-F09-05 Cues Render Cleanly With Zero Raw WebVTT Tags (<c.S1>) @nicos-weg @r3', async ({
    page,
  }) => {
    await gotoFreshApp(page, '/#/nicos-weg');
    await waitForNicosCatalogLoaded(page);
    await nicosEpisodeCards(page).first().click();
    await expect(nicosCueCards(page).first()).toBeVisible({ timeout: 10_000 });

    const allCueTexts = await nicosCueCards(page).allInnerTexts();
    for (const text of allCueTexts) {
      expect(text).not.toMatch(/<c\.|<\/c>|&amp;|&quot;/);
    }
  });
});
