import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for E2E tests.
 * See https://playwright.dev/docs/test-configuration
 */
// Its own port and a Supabase address nothing listens on: e2e can never reuse a
// dev server that is connected to real data.
const PORT = 3100;

export default defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: 'html',

    use: {
        baseURL: `http://localhost:${PORT}`,
        // The service worker would answer requests before the tests' fake backend
        serviceWorkers: 'block',
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
    },

    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
        {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'] },
        },
        {
            name: 'webkit',
            use: { ...devices['Desktop Safari'] },
        },
        /* Mobile viewports */
        {
            name: 'Mobile Chrome',
            use: { ...devices['Pixel 5'] },
        },
        {
            name: 'Mobile Safari',
            use: { ...devices['iPhone 12'] },
        },
    ],

    /* Run local dev server before starting tests */
    webServer: {
        command: `npx next dev -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        env: {
            NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54999',
            NEXT_PUBLIC_SUPABASE_ANON_KEY: 'e2e-not-a-real-key',
            SUPABASE_SERVICE_ROLE_KEY: 'e2e-not-a-real-key',
        },
        reuseExistingServer: !process.env.CI,
        timeout: 120 * 1000,
    },
});
