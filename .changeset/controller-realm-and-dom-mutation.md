---
"@throw-if-null/yesteryear": minor
---

Controllers now accept elements from any same-origin document or shadow root and use that element's own document and window for listeners, geometry, active-element tracking, focus return and positioning; a document whose window is inaccessible or missing raises `invalid-markup` `yesteryear/unsupported-realm` (D-42). After creation, changing children, labels, selected values or disabled states requires `destroy()` and a new `create*` call, except DropdownMenu's items, which remain dynamic.
