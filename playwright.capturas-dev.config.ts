import base from './playwright.config';
import { defineConfig } from '@playwright/test';

/** Capturas contra el servidor de desarrollo (sin compilar). Varias a la vez con CAPTURAS_PORT distinto. */
const PORT = Number(process.env.CAPTURAS_PORT || 3210);
export default defineConfig({
  ...base,
  testDir: 'tests/capturas',
  reporter: [['list']],
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: 'npx tsx tests/capturas/servidor-dev.ts',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { CAPTURAS_PORT: String(PORT) },
  },
});
