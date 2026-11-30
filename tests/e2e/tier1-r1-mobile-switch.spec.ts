import { expect, test } from '@playwright/test';
import {
  clickCirclePlaySentence,
  clickPlaySentence,
  getAllPlayingTrackAudios,
  getSegmentCard,
  getTrackAudioState,
  getVisibleTimeText,
  gotoFreshApp,
  selectTrackByTitle,
  throttleAudioRangeRequests,
  toggleListeningPlaybackMode,
  waitForListeningReady,
  withDesktopPage,
  withMobilePage,
} from './helpers';

test.describe('Tier 1 — F04: Mobile & Desktop 播此句 Switch Fix & Seek Stability @r1', () => {
  test('T1-F04-01 Primary R1 Bug Repro: Mobile S3 -> S1 First-Tap 播此句 Switch (Wegbeschreibung im Betriebsrat) @r1', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);

      await throttleAudioRangeRequests(mobilePage, '**/audio/tracks/goethe_a1_buero.mp3*', 450, 0);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      // Wait for metadata ready before playing S3
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.readyState ?? 0, {
          timeout: 10_000,
        })
        .toBeGreaterThanOrEqual(1);

      // Play S3 (11.2s - 25.4s)
      await clickPlaySentence(mobilePage, 2);
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('3/3');
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 10_000,
        })
        .toBeGreaterThanOrEqual(11.6);

      // Tap S1 播此句 EXACTLY ONCE while S3 is playing
      await clickPlaySentence(mobilePage, 0);

      // 1. Immediate UI update to 1/3 and Pause icon
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('1/3', {
        timeout: 500,
      });
      const pauseBtn = mobilePage.locator('div.lg\\:hidden').getByRole('button', { name: '暂停' });
      await expect(pauseBtn).toBeVisible({ timeout: 500 });

      // 2. Across t = +1.5s and +3.2s: playback MUST stay active (no ~3s auto-pause) and advance strictly
      await mobilePage.waitForTimeout(1600);
      const midSample = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(midSample?.paused).toBe(false);
      expect(midSample?.currentTime ?? 0).toBeGreaterThan(0.5);
      expect(midSample?.currentTime ?? 0).toBeLessThan(4.6);
      await expect(pauseBtn).toBeVisible();

      await mobilePage.waitForTimeout(1600);
      const lateSample = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(lateSample?.paused).toBe(false);
      expect(lateSample?.currentTime ?? 0).toBeGreaterThan(2.0);
      expect(lateSample?.currentTime ?? 0).toBeLessThan(4.6);
      await expect(pauseBtn).toBeVisible();
      const timeText = await getVisibleTimeText(mobilePage);
      expect(timeText).not.toMatch(/^00:00\s*\//);

      // 3. Stops cleanly at S1 end (4.6s) and resets to 00:00
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 6_000,
        })
        .toBe(true);
      await expect(
        mobilePage.locator('div.lg\\:hidden').getByRole('button', { name: '播放' })
      ).toBeVisible();
    });
  });

  test('T1-F04-02 Mobile Forward Switch (S1 -> S3) via 播此句 @r1', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await clickPlaySentence(mobilePage, 0);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 8_000,
        })
        .toBeGreaterThan(1.0);

      await clickPlaySentence(mobilePage, 2);
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('3/3', {
        timeout: 1_000,
      });

      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 5_000,
        })
        .toBeGreaterThanOrEqual(11.0);

      await mobilePage.waitForTimeout(3000);
      const stateAfter3s = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(stateAfter3s?.paused).toBe(false);
      expect(stateAfter3s?.currentTime ?? 0).toBeGreaterThanOrEqual(13.5);
    });
  });

  test('T1-F04-03 Mobile Numbered Circle Button (idx + 1) Single-Sentence Switch @r1', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      // Enable continuous mode globally
      await toggleListeningPlaybackMode(mobilePage);

      // Start S2
      await clickPlaySentence(mobilePage, 1);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 8_000,
        })
        .toBeGreaterThan(5.0);

      // Tap S1 numbered circle button
      await clickCirclePlaySentence(mobilePage, 0);
      await expect(mobilePage.locator('div.lg\\:hidden.fixed.h-14')).toContainText('1/3');

      await mobilePage.waitForTimeout(1500);
      const s1Sample = await getTrackAudioState(mobilePage, 'goethe_a1_buero');
      expect(s1Sample?.paused).toBe(false);
      expect(s1Sample?.currentTime ?? 0).toBeLessThan(4.6);

      // One-shot single mode stops at ~4.6s
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused, {
          timeout: 6_000,
        })
        .toBe(true);
    });
  });

  test('T1-F04-04 Desktop 播此句 S3 -> S1 Switch on Multi-Sentence Track @r1', async ({
    browser,
    page,
  }) => {
    await withDesktopPage(browser, page, async (desktopPage) => {
      await gotoFreshApp(desktopPage);
      await waitForListeningReady(desktopPage, 64);
      await selectTrackByTitle(desktopPage, 'Wegbeschreibung im Betriebsrat');

      await clickPlaySentence(desktopPage, 2);
      await expect(desktopPage.locator('footer')).toContainText('第 3/3 句');
      await desktopPage.waitForTimeout(1500);

      await clickPlaySentence(desktopPage, 0);
      await expect(desktopPage.locator('footer')).toContainText('第 1/3 句', { timeout: 1_000 });
      await expect(getSegmentCard(desktopPage, 0)).toContainText('单句精听中');

      await expect
        .poll(async () => (await getTrackAudioState(desktopPage, 'goethe_a1_buero'))?.currentTime ?? 0, {
          timeout: 5_000,
        })
        .toBeGreaterThan(1.5);

      await expect
        .poll(async () => (await getTrackAudioState(desktopPage, 'goethe_a1_buero'))?.paused, {
          timeout: 6_000,
        })
        .toBe(true);
    });
  });

  test('T1-F04-05 Switch Between Two Different Tracks Mid-Playback @r1', async ({
    browser,
    page,
  }) => {
    await withMobilePage(browser, page, async (mobilePage) => {
      await gotoFreshApp(mobilePage);
      await waitForListeningReady(mobilePage, 64);
      await selectTrackByTitle(mobilePage, 'Wegbeschreibung im Betriebsrat');

      await clickPlaySentence(mobilePage, 1);
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_buero'))?.paused)
        .toBe(false);

      // Switch to another track mid-playback
      await selectTrackByTitle(mobilePage, 'Im Kaufhaus: Beratung beim Pulloverkauf');

      // Previous audio must have stopped immediately
      const playingBeforePlay = await getAllPlayingTrackAudios(mobilePage);
      expect(playingBeforePlay).toHaveLength(0);

      // First tap S1 on new track plays cleanly
      await clickPlaySentence(mobilePage, 0);
      await expect
        .poll(
          async () => (await getTrackAudioState(mobilePage, 'goethe_a1_pullover'))?.currentTime ?? 0,
          { timeout: 6_000 }
        )
        .toBeGreaterThan(1.0);

      const playingAudios = await getAllPlayingTrackAudios(mobilePage);
      expect(playingAudios).toHaveLength(1);
      expect(playingAudios[0].src).toContain('goethe_a1_pullover');

      // Stops cleanly at S1 end (6.8s)
      await expect
        .poll(async () => (await getTrackAudioState(mobilePage, 'goethe_a1_pullover'))?.paused, {
          timeout: 9_000,
        })
        .toBe(true);
    });
  });
});
