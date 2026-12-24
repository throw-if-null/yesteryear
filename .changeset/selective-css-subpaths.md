---
"@throw-if-null/yesteryear": minor
---

The package now publishes selective CSS exports beside the complete `./styles.css`: a shared
`./styles/foundations.css` with the tokens, palettes and font faces, a shared
`./styles/window-chrome.css`, and `./components/<family>/style.css` for every component family
(D-50). Each selective file is standalone, minified and wrapped in the cascade layer `y2`, and
foundations references the packaged fonts relatively as `../fonts/<file>` so the files work from
any non-root mount. Load foundations first, window chrome when the markup uses the shared chrome
classes, then only the families the page uses. The complete stylesheet remains the one-import
path; its gzip budget is raised to 16 KB, with 3 KB for foundations, 1.5 KB for window chrome and
2 KB per family stylesheet.
