# D-43 Simple tier at 2 KB, composite tier at 5 KB

- **Date**: 2026-12-19
- **Decision**: A simple controller stays within **2 KB gzip** (2048 bytes) and a composite or
  popup controller within **5 KB gzip** (5120 bytes). D-34's 1.5 KB and 4.5 KB are superseded for
  those tiers. The 20 KB combined ceiling of D-36 is unchanged.
- **Reason**: UI-081's realm contract (the element's own document and window) joined every
  controller graph: Toggle 1563, Dialog 1730, Sheet 1731 and DockedPanel 1746 bytes cross the
  1536-byte simple tier, and Select reaches 4884 against 4608. The behavior is documented contract,
  and D-31 and D-32 reject trimming it for a budget's sake. As with D-36, the maintainer chose
  durable headroom over a repeated small bump; the D-10 warning rule still flags gradual growth.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A controller crosses 2 KB or 5 KB, or the D-10 warning rule fires twice on one
  tier without a new capability accounting for the growth.
- **Issue**: UI-081
