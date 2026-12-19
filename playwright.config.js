import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './e2e',
    forbidOnly: Boolean(process.env.CI),
    use: { baseURL: 'http://127.0.0.1:4173' },
    webServer: {
        command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: false
    }
});
