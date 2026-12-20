# Browser floor verification

D-02 sets the minimum support floor: `baseline 2024`, that is Chrome and Edge 130, Firefox 132, and
Safari and iOS Safari 18.2. CI's `check`, `test:native` and the Visual comparison run **current**
Playwright engines; current-engine success is not floor evidence, and this page keeps the two
apart.

`npm run test:floor` (`scripts/browser-floor.mjs`) runs the consumer checks against pinned floor
builds and prints the table below. It is not part of the required gate.

## How to reproduce

The floor builds coexist with the current ones in Playwright's cache, installed by the Playwright
release of their vintage:

```sh
npx -y playwright@1.48.2 install chromium        # Chrome 130
npx -y playwright@1.49.0 install firefox webkit  # Firefox 132, WebKit 18.2
# An old Firefox speaks the protocol of its own Playwright release:
npm install --prefix /tmp/y2-floor-driver playwright-core@1.49.0
npm run build
Y2_FLOOR_DRIVER=/tmp/y2-floor-driver npm run test:floor
```

## Recorded results (2026-12-21)

| Engine | Floor build | Reported version | Progressive features | Consumer checks | Result |
|---|---|---|---|---|---|
| chromium | Chrome/Edge 130 | 130.0.6723.31 | anchor positioning: SUPPORTED; invoker commands: absent | ✓ dropdown-menu: opens and Escape closes<br>✓ tooltip: opens on hover<br>✓ tooltip: placed beside its trigger<br>✓ dialog: opens and Escape closes<br>✓ select: native value follows<br>✓ toast: the manager shows a toast | pass |
| firefox | Firefox 132 | 132.0 | anchor positioning: absent; invoker commands: absent | ✓ dropdown-menu: opens and Escape closes<br>✓ tooltip: opens on hover<br>✓ tooltip: placed beside its trigger<br>✓ dialog: opens and Escape closes<br>✓ select: native value follows<br>✓ toast: the manager shows a toast | pass |
| webkit | Safari 18.2 | did not launch | — | — | **fail**: the Ubuntu 20.04 WebKit build needs `libicu66`, `libjpeg8` and `libwebp6`; this host has none of them and no root to install them |

The floor stands for the checks that ran. In Firefox 132 both anchor positioning and invoker
commands are absent, and the tooltip still opens and is placed beside its trigger by the
JavaScript path, the dialog opens and closes through the controller: that is the fallback proof
(`FALLBACK(anchor-positioning)` in `src/positioning/positioning.ts`, `npm run fallbacks`). Chrome
130 already supports anchor positioning, so it does not exercise that fallback; it does exercise
the invoker-command path of the dialog controller (invoker commands absent).

## Accepted gaps

- **Real Safari and Safari 18.2.** Playwright's WebKit is not Safari, and relabelling it would be
  false. The pinned WebKit 18.2 build cannot launch on this host (missing vintage system
  libraries, no root). A hosted device service (BrowserStack, Sauce Labs, LambdaTest) would give
  real Safari and iOS Safari; it needs a paid account and network access this environment has not,
  so this is an explicit release decision, not an invisible assumption.
- **iOS Safari 18.2 and Android Chrome.** Neither can run on Linux; the same hosted service is the
  route. Recorded as gaps for the same reason.
- **Microsoft Edge 130.** The Edge binary is not installed here; the Chromium 130 build of the same
  engine version is the recorded evidence, and Edge's own engine is Chromium.

## Separately named evidence

- **Minimum-floor** (this page): pinned Chrome 130 and Firefox 132 builds through `test:floor`.
- **Current-engine** (CI): the current Playwright Chromium, Firefox and WebKit, in `check`,
  `test:native`, the consumer suite and the Visual comparison. Their green result says nothing
  about the floor and is never reported as floor evidence.
