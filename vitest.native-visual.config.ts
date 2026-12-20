import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'

const ci = Boolean(process.env.CI)

// Compares screenshots of every native story with the baselines in native-visual/__screenshots__/,
// outside `npm test`. Font rendering differs between machines, so the screenshots are compared only
// in CI's Linux Chromium (D-09): elsewhere they are skipped unless UI_VISUAL=1.
export default defineConfig({
  test: {
    // A baseline is written only with --update, never as a side effect of a comparison. A story
    // without a baseline fails.
    update: 'none',
    projects: [
      {
        extends: true,
        test: {
          name: 'native-visual',
          include: ['native-visual/visual.test.ts'],
          setupFiles: ['native-visual/setup.ts'],
          // One fixed viewport, the one of the legacy screenshots, so that both can be compared.
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
            viewport: { width: 800, height: 600 },
            screenshotFailures: false,
            // The comparison tolerates a few mismatched pixels (D-33): the CI runners'
            // antialiasing of curved edges differs by a handful of pixels between runs of the
            // same state (measured: 12 of 480 000), and a real rendering change moves far more.
            // Animations are allowed: the visual test settles the finite visual ones itself
            // (settleAnimations), and fast-forwarding them to completion would also end the
            // Toast's non-visual timeout animation and close the toast before its capture (UI-068).
            expect: { toMatchScreenshot: { comparatorOptions: { allowedMismatchedPixels: 64 }, screenshotOptions: { animations: 'allow' } } },
          },
          provide: { nativeVisualEnabled: ci || process.env.UI_VISUAL === '1' },
        },
      },
    ],
  },
})
