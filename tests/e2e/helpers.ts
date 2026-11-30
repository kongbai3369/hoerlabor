import {
  devices,
  expect,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test';

export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
  userAgent: devices['iPhone 13'].userAgent,
};

export const DESKTOP_CONTEXT_OPTIONS = {
  viewport: { width: 1280, height: 800 },
  hasTouch: false,
  isMobile: false,
};

export interface AudioSpyInstanceSnapshot {
  index: number;
  src: string;
  currentSrc: string;
  paused: boolean;
  ended: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  seeking: boolean;
  readyState: number;
}

export interface VideoSnapshot {
  exists: boolean;
  src: string;
  currentSrc: string;
  paused: boolean;
  ended: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  seeking: boolean;
  readyState: number;
  hasPlaysInline: boolean;
  hasCrossOrigin: boolean;
}

export function isMobileViewport(page: Page): boolean {
  const width = page.viewportSize()?.width ?? 1280;
  return width < 1024;
}

export async function installAudioSpy(target: Page | BrowserContext): Promise<void> {
  await target.addInitScript(() => {
    const w = window as unknown as {
      __e2eAudioSpyInstalled?: boolean;
      __e2eAudioInstances?: HTMLAudioElement[];
    };
    if (w.__e2eAudioSpyInstalled) return;
    w.__e2eAudioSpyInstalled = true;
    w.__e2eAudioInstances = [];

    const NativeAudio = window.Audio;
    const ProxiedAudio = new Proxy(NativeAudio, {
      construct(targetCtor, args, newTarget) {
        const instance = Reflect.construct(targetCtor, args, newTarget) as HTMLAudioElement;
        w.__e2eAudioInstances?.push(instance);
        return instance;
      },
    });
    window.Audio = ProxiedAudio;
  });
}

export async function withMobilePage<T>(
  browser: Browser,
  currentPage: Page,
  fn: (mobilePage: Page) => Promise<T>
): Promise<T> {
  if (isMobileViewport(currentPage)) {
    return fn(currentPage);
  }
  const ctx = await browser.newContext(MOBILE_CONTEXT_OPTIONS);
  await installAudioSpy(ctx);
  const mobilePage = await ctx.newPage();
  try {
    return await fn(mobilePage);
  } finally {
    await ctx.close();
  }
}

export async function withDesktopPage<T>(
  browser: Browser,
  currentPage: Page,
  fn: (desktopPage: Page) => Promise<T>
): Promise<T> {
  if (!isMobileViewport(currentPage)) {
    return fn(currentPage);
  }
  const ctx = await browser.newContext(DESKTOP_CONTEXT_OPTIONS);
  await installAudioSpy(ctx);
  const desktopPage = await ctx.newPage();
  try {
    return await fn(desktopPage);
  } finally {
    await ctx.close();
  }
}

export async function gotoFreshApp(page: Page, path = '/'): Promise<void> {
  await installAudioSpy(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    window.localStorage.clear();
  });
  await page.goto(path, { waitUntil: 'domcontentloaded' });
}

export async function waitForListeningReady(page: Page, expectCount = 64): Promise<void> {
  if (isMobileViewport(page)) {
    const navBtn = page.locator('nav').getByRole('button', { name: /曲库/ });
    await expect(navBtn).toBeVisible();
    await expect(navBtn).toContainText(String(expectCount), { timeout: 15_000 });
  } else {
    const badge = page.locator('aside').first().getByText(new RegExp(`/${expectCount}\\s*已练`));
    await expect(badge).toBeVisible({ timeout: 15_000 });
  }
}

export async function openTrackLibrary(page: Page): Promise<void> {
  if (isMobileViewport(page)) {
    await page.locator('nav').getByRole('button', { name: /曲库/ }).click();
    await expect(page.getByPlaceholder('搜标题、考点、来源…')).toBeVisible();
  }
}

export async function selectTrackByTitle(page: Page, title: string): Promise<void> {
  await openTrackLibrary(page);
  const trackBtn = page
    .locator('aside')
    .first()
    .locator('button')
    .filter({ has: page.locator('h3', { hasText: title }) })
    .first();
  await expect(trackBtn).toBeVisible({ timeout: 10_000 });
  await trackBtn.click();
  await expect(page.locator('main h2')).toContainText(title, { timeout: 10_000 });
}

export function getSegmentCard(page: Page, zeroBasedIndex: number): Locator {
  return page
    .locator('main button', { hasText: '播此句' })
    .nth(zeroBasedIndex)
    .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
}

export async function clickPlaySentence(page: Page, zeroBasedIndex: number): Promise<void> {
  const btn = page.locator('main button', { hasText: '播此句' }).nth(zeroBasedIndex);
  await expect(btn).toBeVisible();
  if (isMobileViewport(page)) {
    await btn.tap();
  } else {
    await btn.click();
  }
}

export async function clickCirclePlaySentence(page: Page, zeroBasedIndex: number): Promise<void> {
  const btn = page.locator(
    `main button[title*="点击立即精听第 ${zeroBasedIndex + 1} 句"]`
  );
  await expect(btn).toBeVisible();
  if (isMobileViewport(page)) {
    await btn.tap();
  } else {
    await btn.click();
  }
}

export async function openMobileDrawer(page: Page): Promise<void> {
  const miniBarInfo = page.locator('div.lg\\:hidden button').filter({ hasText: /\d+\/\d+/ }).first();
  await expect(miniBarInfo).toBeVisible();
  await miniBarInfo.click();
  await expect(page.getByText('播放倍速')).toBeVisible();
}

export async function closeMobileDrawer(page: Page): Promise<void> {
  const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
  if (await drawer.isVisible()) {
    await drawer.locator('button').first().click();
    await expect(drawer).toBeHidden();
  }
}

export async function setListeningDisplayMode(
  page: Page,
  modeLabel: '盲听' | '纯德' | '中德' | '听写'
): Promise<void> {
  if (isMobileViewport(page)) {
    await openMobileDrawer(page);
    const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
    await drawer.getByRole('button', { name: modeLabel }).click();
    await closeMobileDrawer(page);
  } else {
    await page.locator('footer').getByRole('button', { name: modeLabel }).click();
  }
}

export async function setListeningSpeed(
  page: Page,
  speedLabel: '0.8x' | '0.9x' | '1x' | '1.2x' | '1.5x'
): Promise<void> {
  if (isMobileViewport(page)) {
    await openMobileDrawer(page);
    const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
    await drawer.getByRole('button', { name: speedLabel, exact: true }).click();
    await closeMobileDrawer(page);
  } else {
    await page.locator('footer').getByRole('button', { name: speedLabel, exact: true }).click();
  }
}

export async function toggleListeningPlaybackMode(page: Page): Promise<void> {
  if (isMobileViewport(page)) {
    await openMobileDrawer(page);
    const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
    await drawer.getByRole('button', { name: /单句精听|连续播放/ }).click();
    await closeMobileDrawer(page);
  } else {
    await page.locator('footer').getByRole('button', { name: /单句精听|连续连播/ }).click();
  }
}

export async function toggleListeningLoop(page: Page): Promise<void> {
  if (isMobileViewport(page)) {
    await openMobileDrawer(page);
    const drawer = page.locator('div.lg\\:hidden.fixed.inset-x-0.bottom-0.rounded-t-3xl');
    await drawer.getByRole('button', { name: /循环:/ }).click();
    await closeMobileDrawer(page);
  } else {
    await page.locator('footer').getByRole('button', { name: '单句循环' }).click();
  }
}

export function getVisiblePlayPauseButton(page: Page): Locator {
  if (isMobileViewport(page)) {
    return page
      .locator('div.lg\\:hidden')
      .getByRole('button', { name: /^(播放|暂停)$/ })
      .first();
  }
  return page.locator('footer').getByTitle('播放 / 暂停 (Space)');
}

export function getVisiblePrevButton(page: Page): Locator {
  if (isMobileViewport(page)) {
    return page.locator('div.lg\\:hidden').getByRole('button', { name: '上一句' }).first();
  }
  return page.locator('footer').getByTitle('上一句 (←)');
}

export function getVisibleNextButton(page: Page): Locator {
  if (isMobileViewport(page)) {
    return page.locator('div.lg\\:hidden').getByRole('button', { name: '下一句' }).first();
  }
  return page.locator('footer').getByTitle('下一句 (→)');
}

export async function getVisibleTimeText(page: Page): Promise<string> {
  if (isMobileViewport(page)) {
    const miniBar = page.locator('div.lg\\:hidden.fixed.h-14');
    const text = await miniBar.innerText();
    const match = text.match(/\d{2}:\d{2}\s*\/\s*\d{2}:\d{2}/);
    return match ? match[0] : '';
  }
  const footerText = await page.locator('footer').innerText();
  const match = footerText.match(/\d{2}:\d{2}\s*\/\s*\d{2}:\d{2}/);
  return match ? match[0] : '';
}

export async function getTrackAudioState(
  page: Page,
  urlHint?: string
): Promise<AudioSpyInstanceSnapshot | null> {
  return page.evaluate((hint) => {
    const instances =
      (window as unknown as { __e2eAudioInstances?: HTMLAudioElement[] })
        .__e2eAudioInstances ?? [];
    const candidates = instances
      .map((a, idx) => ({
        index: idx,
        src: a.src || '',
        currentSrc: a.currentSrc || '',
        paused: a.paused,
        ended: a.ended,
        currentTime: a.currentTime,
        duration: Number.isFinite(a.duration) ? a.duration : 0,
        playbackRate: a.playbackRate,
        seeking: a.seeking,
        readyState: a.readyState,
      }))
      .filter((item) => {
        const effectiveSrc = item.currentSrc || item.src;
        if (!effectiveSrc || effectiveSrc.startsWith('data:')) return false;
        if (effectiveSrc.includes('/audio/words/')) return false;
        if (hint && !effectiveSrc.includes(hint)) return false;
        return true;
      });
    return candidates.length > 0 ? candidates[candidates.length - 1] : null;
  }, urlHint);
}

export async function getAllPlayingTrackAudios(
  page: Page
): Promise<AudioSpyInstanceSnapshot[]> {
  return page.evaluate(() => {
    const instances =
      (window as unknown as { __e2eAudioInstances?: HTMLAudioElement[] })
        .__e2eAudioInstances ?? [];
    return instances
      .map((a, idx) => ({
        index: idx,
        src: a.src || '',
        currentSrc: a.currentSrc || '',
        paused: a.paused,
        ended: a.ended,
        currentTime: a.currentTime,
        duration: Number.isFinite(a.duration) ? a.duration : 0,
        playbackRate: a.playbackRate,
        seeking: a.seeking,
        readyState: a.readyState,
      }))
      .filter((item) => {
        const effectiveSrc = item.currentSrc || item.src;
        return (
          Boolean(effectiveSrc) &&
          !effectiveSrc.startsWith('data:') &&
          !effectiveSrc.includes('/audio/words/') &&
          !item.paused &&
          !item.ended
        );
      });
  });
}

export async function throttleAudioRangeRequests(
  page: Page,
  urlGlob: string,
  rangeDelayMs: number,
  initialDelayMs = 0
): Promise<void> {
  await page.route(urlGlob, async (route) => {
    const headers = route.request().headers();
    const hasRange = Boolean(headers.range);
    const delay = hasRange ? rangeDelayMs : initialDelayMs;
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    const response = await route.fetch();
    await route.fulfill({ response });
  });
}

export async function openVocabPane(page: Page): Promise<void> {
  if (isMobileViewport(page)) {
    await page.locator('nav').getByRole('button', { name: /核心词/ }).click();
  }
}

// ============================================================================
// Resilient Nicos Weg Contract Locators (PROJECT.md § Interface Contracts)
// ============================================================================

export function nicosNavButton(page: Page): Locator {
  if (isMobileViewport(page)) {
    return page
      .getByTestId('mobile-nav-nicos-weg')
      .or(page.locator('nav').getByRole('button', { name: /Nicos/i }))
      .first();
  }
  return page
    .getByTestId('nav-nicos-weg')
    .or(page.getByRole('button', { name: /Nicos Weg/i }))
    .first();
}

export function listeningNavButton(page: Page): Locator {
  if (isMobileViewport(page)) {
    return page
      .getByTestId('mobile-nav-listening')
      .or(page.locator('nav').getByRole('button', { name: /精听/i }))
      .first();
  }
  return page
    .getByTestId('nav-listening')
    .or(page.getByRole('button', { name: /精听训练|HörLabor/i }))
    .first();
}

export function nicosPageRoot(page: Page): Locator {
  return page.getByTestId('nicos-weg-page');
}

export function nicosLevelTab(page: Page, level: 'A1' | 'A2' | 'B1'): Locator {
  return page
    .getByTestId(`nw-level-${level}`)
    .or(
      nicosPageRoot(page)
        .getByRole('tab', { name: new RegExp(`^${level}\\b`) })
        .or(nicosPageRoot(page).getByRole('button', { name: new RegExp(`^${level}\\b`) }))
    )
    .first();
}

export function nicosSearchInput(page: Page): Locator {
  return page
    .getByTestId('nw-search-input')
    .or(nicosPageRoot(page).getByPlaceholder(/搜索|剧集|标题|Nicos/i))
    .first();
}

export function nicosUnitFilter(page: Page): Locator {
  return page
    .getByTestId('nw-unit-filter')
    .or(nicosPageRoot(page).locator('select'))
    .first();
}

export function nicosEpisodeCards(page: Page): Locator {
  return page
    .getByTestId('nw-episode-card')
    .or(nicosPageRoot(page).locator('[data-episode-id]'));
}

export function nicosVideo(page: Page): Locator {
  return page.locator('[data-testid="nw-video"], video').first();
}

export function nicosPlayToggle(page: Page): Locator {
  return page
    .getByTestId('nw-play-toggle')
    .or(nicosPageRoot(page).getByRole('button', { name: /^(播放|暂停|播放整段|暂停播放)$/ }))
    .first();
}

export function nicosQualityToggle(page: Page): Locator {
  return page
    .getByTestId('nw-quality-toggle')
    .or(nicosPageRoot(page).getByRole('button', { name: /\b(HD|SD|高清|标清)\b/i }))
    .first();
}

export function nicosSpeedControl(page: Page, rate: string): Locator {
  return page
    .getByTestId(`nw-speed-${rate}`)
    .or(
      nicosPageRoot(page).getByRole('button', {
        name: new RegExp(`^${rate.replace('.', '\\.')}x?$`),
      })
    )
    .first();
}

export function nicosSpeedSlider(page: Page): Locator {
  return page
    .getByTestId('nw-speed-slider')
    .or(nicosPageRoot(page).locator('input[type="range"][min="0.5"][max="2"]'))
    .first();
}

export function nicosModeButton(
  page: Page,
  mode: 'bilingual' | 'de_only' | 'blind'
): Locator {
  const labelMap = {
    bilingual: /双语|中德/,
    de_only: /仅德语|纯德/,
    blind: /盲听/,
  };
  return page
    .getByTestId(`nw-mode-${mode}`)
    .or(nicosPageRoot(page).getByRole('button', { name: labelMap[mode] }))
    .first();
}

export function nicosCueCards(page: Page): Locator {
  return page
    .getByTestId('nw-cue-card')
    .or(nicosPageRoot(page).locator('[data-cue-index]'));
}

export function nicosCuePlayButtons(page: Page): Locator {
  return page
    .getByTestId('nw-cue-play')
    .or(nicosCueCards(page).getByRole('button', { name: /播此句|播放此句|单句|播放/ }));
}

export function nicosCueGerman(cueCard: Locator): Locator {
  return cueCard.getByTestId('nw-cue-de');
}

export function nicosCueChinese(cueCard: Locator): Locator {
  return cueCard.getByTestId('nw-cue-zh');
}

export async function openNicosWeg(page: Page): Promise<void> {
  await nicosNavButton(page).click();
  await expect(nicosPageRoot(page)).toBeVisible({ timeout: 10_000 });
  await expect
    .poll(() => page.evaluate(() => window.location.hash))
    .toBe('#/nicos-weg');
}

export async function waitForNicosCatalogLoaded(page: Page): Promise<void> {
  await expect(nicosEpisodeCards(page).first()).toBeVisible({ timeout: 15_000 });
}

export async function getVideoState(page: Page): Promise<VideoSnapshot> {
  return page.evaluate(() => {
    const video =
      (document.querySelector('[data-testid="nw-video"]') as HTMLVideoElement | null) ||
      (document.querySelector('video') as HTMLVideoElement | null);
    if (!video) {
      return {
        exists: false,
        src: '',
        currentSrc: '',
        paused: true,
        ended: false,
        currentTime: 0,
        duration: 0,
        playbackRate: 1,
        seeking: false,
        readyState: 0,
        hasPlaysInline: false,
        hasCrossOrigin: false,
      };
    }
    return {
      exists: true,
      src: video.getAttribute('src') || video.src || '',
      currentSrc: video.currentSrc || '',
      paused: video.paused,
      ended: video.ended,
      currentTime: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      playbackRate: video.playbackRate,
      seeking: video.seeking,
      readyState: video.readyState,
      hasPlaysInline: video.playsInline || video.hasAttribute('playsinline'),
      hasCrossOrigin: video.hasAttribute('crossorigin'),
    };
  });
}

export async function waitForVideoMetadata(page: Page, timeout = 20_000): Promise<void> {
  await expect
    .poll(async () => (await getVideoState(page)).readyState, { timeout })
    .toBeGreaterThanOrEqual(1);
}
