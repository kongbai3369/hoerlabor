import { expect, test } from '@playwright/test';
import {
  clickPlaySentence,
  getSegmentCard,
  getTrackAudioState,
  getVisiblePlayPauseButton,
  getVisiblePrevButton,
  getVisibleNextButton,
  gotoFreshApp,
  isMobileViewport,
  openMobileDrawer,
  openTrackLibrary,
  openVocabPane,
  selectTrackByTitle,
  setListeningDisplayMode,
  setListeningSpeed,
  toggleListeningLoop,
  toggleListeningPlaybackMode,
  waitForListeningReady,
  withDesktopPage,
  withMobilePage,
} from './helpers';

test.describe('Tier 1 — F01: HörLabor Track Catalog, Multi-Filter & Custom Import @regression', () => {
  test('T1-F01-01 Initial 64-Track Catalog Hydration @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    await expect(aside.getByText(/\/64\s*已练/)).toBeVisible();

    const trackButtons = aside.locator('div.flex-1.overflow-y-auto > button');
    await expect(trackButtons).toHaveCount(64);
    await expect(aside.locator('h3', { hasText: 'Im Kaufhaus: Beratung beim Pulloverkauf' })).toBeVisible();
    await expect(aside.locator('h3', { hasText: 'Wegbeschreibung im Betriebsrat' })).toBeVisible();
  });

  test('T1-F01-02 CEFR Level Filter (A1, B1, TestDaF) @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    const trackCards = aside.locator('div.flex-1.overflow-y-auto > button');

    for (const level of ['A1', 'B1', 'TestDaF'] as const) {
      const levelBtn = aside.getByRole('button', { name: new RegExp(`^${level}\\s+\\d+$`) });
      const btnText = await levelBtn.innerText();
      const expectedCount = Number(btnText.match(/(\d+)\s*$/)?.[1] ?? 0);
      expect(expectedCount).toBeGreaterThan(0);

      await levelBtn.click();
      await expect(trackCards).toHaveCount(expectedCount);
      const badgeTexts = await trackCards.locator('span').first().allInnerTexts();
      for (const text of badgeTexts) {
        expect(text.trim()).toBe(level);
      }
    }

    await aside.getByRole('button', { name: /全部等级/ }).click();
    await expect(trackCards).toHaveCount(64);
  });

  test('T1-F01-03 Source Category & Secondary Source Pill Filtering @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    const trackCards = aside.locator('div.flex-1.overflow-y-auto > button');

    await aside.getByRole('button', { name: /慢速新闻/ }).click();
    const filteredAfterNews = await trackCards.count();
    expect(filteredAfterNews).toBeGreaterThan(0);
    expect(filteredAfterNews).toBeLessThan(64);

    await aside.getByRole('button', { name: /^简明新闻\s+\d+$/ }).click();
    const nlCount = await trackCards.count();
    expect(nlCount).toBeGreaterThan(0);
    const firstCardText = await trackCards.first().innerText();
    expect(firstCardText).toMatch(/简明新闻|Nachrichtenleicht/);

    await aside.getByRole('button', { name: /全部\s*\(64\)/ }).click();
    await expect(trackCards).toHaveCount(64);
  });

  test('T1-F01-04 Keyword Search & Clear Button @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    const searchInput = aside.getByPlaceholder('搜标题、考点、来源…');
    const trackCards = aside.locator('div.flex-1.overflow-y-auto > button');

    await searchInput.fill('Betriebsrat');
    await expect(trackCards).toHaveCount(1);
    await expect(trackCards.first()).toContainText('Wegbeschreibung im Betriebsrat');

    await aside.getByRole('button', { name: '清空搜索' }).click();
    await expect(searchInput).toHaveValue('');
    await expect(trackCards).toHaveCount(64);
  });

  test('T1-F01-05 Custom Track Import Modal @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await openTrackLibrary(page);

    const aside = page.locator('aside').first();
    await aside.getByTitle('导入自定义德语语料').click();

    await page.getByPlaceholder('例如：DW Top-Thema 或教材第 3 课').fill('E2E Custom Satz');
    await page.locator('form select').first().selectOption('B1');
    await page
      .getByPlaceholder('在此粘贴德语听力原文，支持多句连段或每行一句...')
      .fill('Guten Tag. Wie geht es Ihnen?');
    await page
      .getByPlaceholder('可留空，或按行粘贴对应中文翻译...')
      .fill('您好。\n您最近怎么样？');
    await page.getByRole('button', { name: '生成精听与听写曲目' }).click();

    await expect(page.getByText('导入自定义德语听力语料')).toBeHidden();
    await expect(page.locator('main h2')).toContainText('E2E Custom Satz');
    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(2);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await openTrackLibrary(page);
    await expect(aside.locator('h3', { hasText: 'E2E Custom Satz' })).toBeVisible();
  });
});

test.describe('Tier 1 — F02: HörLabor Transcript Modes, Word Lookup, Starred & Vocab/Anki Export @regression', () => {
  test('T1-F02-01 4-State Display Mode Switching (中德 / 纯德 / 盲听 / 听写) @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    const chineseLine = '啊，不好意思，请问企业职工委员会的施耐德先生在哪里？';
    await expect(page.locator('main')).toContainText(chineseLine);

    await setListeningDisplayMode(page, '纯德');
    await expect(page.locator('main')).toContainText('Verzeihung');
    await expect(page.locator('main')).not.toContainText(chineseLine);

    await setListeningDisplayMode(page, '盲听');
    await expect(page.locator('main').getByText('盲听训练中：点击卡片可重新听句').first()).toBeVisible();
    await expect(page.locator('main div.blur-md').first()).toBeVisible();
    await expect(page.locator('main')).not.toContainText(chineseLine);

    await setListeningDisplayMode(page, '听写');
    await expect(page.locator('main input[type="text"]').first()).toBeVisible();
    for (const ch of ['ä', 'ö', 'ü', 'ß']) {
      await expect(page.locator('main header').getByRole('button', { name: ch, exact: true })).toBeVisible();
    }

    await setListeningDisplayMode(page, '中德');
    await expect(page.locator('main')).toContainText(chineseLine);
  });

  test('T1-F02-02 Blind Mode Per-Sentence Peek (核对原文 / 遮罩) @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');
    await setListeningDisplayMode(page, '盲听');

    const card1 = getSegmentCard(page, 0);
    const card2 = getSegmentCard(page, 1);
    await expect(card1.locator('.blur-md')).toBeVisible();
    await expect(card2.locator('.blur-md')).toBeVisible();

    await card1.getByRole('button', { name: '核对原文' }).click();
    await expect(card1.locator('.blur-md')).toHaveCount(0);
    await expect(card1).toContainText('啊，不好意思，请问企业职工委员会的施耐德先生在哪里？');
    await expect(card2.locator('.blur-md')).toBeVisible();

    await card1.getByRole('button', { name: '遮罩' }).click();
    await expect(card1.locator('.blur-md')).toBeVisible();
    await expect(card1).not.toContainText('啊，不好意思，请问企业职工委员会的施耐德先生在哪里？');
  });

  test('T1-F02-03 Dictation Cloze Input & Umlaut Insertion @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');
    await setListeningDisplayMode(page, '听写');

    const inputs = page.locator('main input[type="text"]');
    await expect(inputs.first()).toBeVisible();

    await inputs.nth(0).fill('Verzeihung');
    const firstInputWrapper = inputs.nth(0).locator('xpath=..');
    await expect(firstInputWrapper.locator('svg.text-emerald-600')).toBeVisible();
    await expect(page.locator('main header')).toContainText('1/');

    await inputs.nth(1).click();
    const umlautBtn = page.locator('main header').getByRole('button', { name: 'ä', exact: true });
    await umlautBtn.dispatchEvent('mousedown');
    await expect(inputs.nth(1)).toHaveValue('ä');
    await expect(inputs.nth(1)).toBeFocused();
  });

  test('T1-F02-04 Starred Difficult Sentences (难句本) Filter @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(3);
    const card2 = getSegmentCard(page, 1);
    await card2.getByTitle('标记为重点难句').click();

    const starredFilterBtn = page.locator('main header').getByRole('button', { name: /难句本 \(1\)/ });
    await expect(starredFilterBtn).toBeVisible();
    await starredFilterBtn.click();

    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(1);
    await expect(page.locator('main')).toContainText('Zimmer Nummer 254');

    await starredFilterBtn.click();
    await expect(page.locator('main button', { hasText: '播此句' })).toHaveCount(3);
  });

  test('T1-F02-05 VocabPanel Tabs, Quiz Mode & Anki TSV Copy/Download @regression', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');
    await openVocabPane(page);

    const vocabAside = page.locator('aside').nth(1);
    await vocabAside.getByTitle('加入生词本').first().click();

    const savedTab = vocabAside.getByRole('button', { name: /生词本 \(1\)/ });
    await expect(savedTab).toBeVisible();
    await savedTab.click();

    await vocabAside.getByRole('button', { name: '自测遮义' }).click();
    await expect(vocabAside.getByRole('button', { name: '自测模式: 开' })).toBeVisible();
    await expect(vocabAside.locator('.blur-sm').first()).toBeVisible();

    await vocabAside.getByRole('button', { name: '复制 TSV' }).click();
    await expect(vocabAside.getByText('已复制 TSV')).toBeVisible();
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('\t');

    const downloadPromise = page.waitForEvent('download');
    await vocabAside.getByRole('button', { name: '下载 .tsv' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('anki-deutsch-A1-goethe-a1-buero-02.tsv');
  });
});

test.describe('Tier 1 — F03: HörLabor PlayerBar, Keyboard Shortcuts & Mobile Drawer @regression', () => {
  test('T1-F03-01 Continuous Play, Pause, Prev/Next Segment Stepping @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    await toggleListeningPlaybackMode(page);

    const playPauseBtn = getVisiblePlayPauseButton(page);
    await playPauseBtn.click();

    await expect
      .poll(async () => (await getTrackAudioState(page, 'goethe_a1_buero'))?.currentTime ?? 0, {
        timeout: 8_000,
      })
      .toBeGreaterThan(0.5);

    await getVisibleNextButton(page).click();
    await expect
      .poll(async () => {
        if (isMobileViewport(page)) {
          return page.locator('div.lg\\:hidden.fixed.h-14').innerText();
        }
        return page.locator('footer').innerText();
      })
      .toMatch(/(?:^|\D)2\/3(?:\D|$)/);

    await getVisiblePrevButton(page).click();
    await expect
      .poll(async () => {
        if (isMobileViewport(page)) {
          return page.locator('div.lg\\:hidden.fixed.h-14').innerText();
        }
        return page.locator('footer').innerText();
      })
      .toMatch(/(?:^|\D)1\/3(?:\D|$)/);

    await playPauseBtn.click();
    await expect
      .poll(async () => (await getTrackAudioState(page, 'goethe_a1_buero'))?.paused)
      .toBe(true);
  });

  test('T1-F03-02 Playback Speed Buttons (0.8x..1.5x) @regression', async ({ page }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    await clickPlaySentence(page, 0);
    await expect
      .poll(async () => (await getTrackAudioState(page, 'goethe_a1_buero'))?.paused)
      .toBe(false);

    const cases: Array<{ label: '0.8x' | '1.2x' | '1.5x' | '1x'; rate: number }> = [
      { label: '0.8x', rate: 0.8 },
      { label: '1.2x', rate: 1.2 },
      { label: '1.5x', rate: 1.5 },
      { label: '1x', rate: 1.0 },
    ];

    for (const c of cases) {
      await setListeningSpeed(page, c.label);
      const state = await getTrackAudioState(page, 'goethe_a1_buero');
      expect(state?.playbackRate).toBeCloseTo(c.rate, 2);
    }
  });

  test('T1-F03-03 Single-Sentence Loop (单句循环) & Auto-Pause (跟读停 2s / 4s) Toggles @regression', async ({
    page,
  }) => {
    await gotoFreshApp(page);
    await waitForListeningReady(page, 64);
    await selectTrackByTitle(page, 'Wegbeschreibung im Betriebsrat');

    await toggleListeningLoop(page);
    if (isMobileViewport(page)) {
      await expect(page.locator('div.lg\\:hidden.fixed.h-14')).toContainText('循环');
      await openMobileDrawer(page);
      const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
      const pauseBtn = drawer.getByRole('button', { name: /停顿/ });
      await pauseBtn.click();
      await expect(pauseBtn).toContainText('停顿 2s');
      await pauseBtn.click();
      await expect(pauseBtn).toContainText('停顿 4s');
    } else {
      const footer = page.locator('footer');
      await expect(footer.getByRole('button', { name: '单句循环' })).toHaveClass(/amber/);
      const pauseBtn = footer.getByRole('button', { name: /连播无停顿|跟读停/ });
      await pauseBtn.click();
      await expect(pauseBtn).toContainText('跟读停 2s');
      await pauseBtn.click();
      await expect(pauseBtn).toContainText('跟读停 4s');
    }
  });

  test('T1-F03-04 Desktop Keyboard Shortcuts (Space, ArrowRight, ArrowLeft, KeyL, Digit2) @regression', async ({
    browser,
    page,
  }) => {
    await withDesktopPage(browser, page, async (desktopPage) => {
      await gotoFreshApp(desktopPage);
      await waitForListeningReady(desktopPage, 64);
      await selectTrackByTitle(desktopPage, 'Wegbeschreibung im Betriebsrat');

      await desktopPage.locator('main h2').click();
      await desktopPage.keyboard.press('Digit2');
      await expect(desktopPage.locator('footer')).toContainText('第 2/3 句');

      await expect
        .poll(async () => (await getTrackAudioState(desktopPage, 'goethe_a1_buero'))?.paused)
        .toBe(false);

      await desktopPage.keyboard.press('Space');
      await expect
        .poll(async () => (await getTrackAudioState(desktopPage, 'goethe_a1_buero'))?.paused)
        .toBe(true);

      await desktopPage.keyboard.press('ArrowRight');
      await expect(desktopPage.locator('footer')).toContainText('第 3/3 句');

      await desktopPage.keyboard.press('ArrowLeft');
      await expect(desktopPage.locator('footer')).toContainText('第 2/3 句');

      await desktopPage.keyboard.press('KeyL');
      await expect(desktopPage.locator('footer').getByRole('button', { name: '单句循环' })).toHaveClass(
        /amber/
      );
    });
  });

  test('T1-F03-05 Mobile Mini-Bar & Slide-Up Control Drawer @regression', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await openMobileDrawer(mobilePage);
      const drawer = mobilePage.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
      await expect(drawer.getByText('播放倍速')).toBeVisible();
      await expect(drawer.getByText('字幕与训练模式')).toBeVisible();

      await drawer.getByRole('button', { name: '1.5x', exact: true }).click();
      await drawer.getByRole('button', { name: '纯德' }).click();
      await drawer.locator('button').first().click();

      await expect(drawer).toBeHidden();
      await expect(mobilePage.locator('main')).not.toContainText(
        '啊，不好意思，请问企业职工委员会的施耐德先生在哪里？'
      );

      const audioState = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(audioState?.playbackRate).toBeCloseTo(1.5, 2);
    });
  });
});
