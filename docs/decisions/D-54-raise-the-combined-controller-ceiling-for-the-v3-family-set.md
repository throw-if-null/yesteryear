# D-54 Raise the combined controller ceiling for the v3 family set

- **Date**: 2026-12-26
- **Decision**: The combined common-interactive ceiling rises from 20 KB to **30 KB**
  (30720 bytes), refining D-36. The per-controller tiers of D-34 and D-43 are unchanged, and
  D-10's regression warning (growth over both 5 % and 0.5 KB on the combined row) still applies
  between ceilings.
- **Reason**: The 14-controller set crossed 20 KB at UI-114 (20,994 B against D-36's 20,480
  ceiling), which is D-36's own named revisit condition. The remaining v3.0 controllers
  (tag-input, file-upload, markdown-editor) project the completed family set to roughly 28.5 KB,
  so a smaller raise would re-trigger at the next controller — the repeated renegotiation D-36
  was created to end. 30 KB covers the planned set with durable headroom; the number only
  reaches a consumer who imports every controller.
- **Decided by**: Mirza Merdovic
- **Revisit when**: The combined set crosses 30 KB, or the D-10 warning rule fires twice on the
  combined row without a new controller accounting for the growth.
- **Issue**: UI-114