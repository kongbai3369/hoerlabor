import fs from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const EDGE_EXECUTABLE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const hasExplicitEdgeBinary = fs.existsSync(EDGE_EXECUTABLE_PATH);

const edgeBrowserUse = hasExplicitEdgeBinary
  ? {
      launchOptions: {
        executablePath: EDGE_EXECUTABLE_PATH,
        args: ['--mute-audio'],
      },
    }
  : {
      channel: 'msedge' as const,
      launchOptions: {
        args: ['--mute-audio'],
      },
    };

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
    ...edgeBrowserUse,
  },
  projects: [
    {
      name: 'desktop-edge',
      use: {
        viewport: { width: 1280, height: 800 },
        hasTouch: false,
        isMobile: false,
        ...edgeBrowserUse,
      },
    },
    {
      name: 'mobile-edge',
      use: {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 3,
        userAgent: devices['iPhone 13'].userAgent,
        ...edgeBrowserUse,
      },
    },
  ],
  webServer: {
    command: 'node ./node_modules/vite/bin/vite.js preview --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
