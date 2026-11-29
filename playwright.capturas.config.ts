import base from './playwright.config';
import { defineConfig } from '@playwright/test';

/** Capturas de pantalla para revisión de diseño (no son pruebas): npm run capturas */
export default defineConfig({ ...base, testDir: 'tests/capturas', reporter: [['list']] });
