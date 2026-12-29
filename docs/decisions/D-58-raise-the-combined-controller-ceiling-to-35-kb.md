# D-58 Raise the combined controller ceiling to 35 KB

- **Date**: 2026-12-29
- **Decision**: The combined common-interactive ceiling rises from 30 KB to **35 KB**
  (35840 bytes), refining D-54. The per-controller tiers of D-43 are unchanged, and
  D-10's regression warning (growth over both 5 % and 0.5 KB on the combined row) still
  applies between ceilings.
- **Reason**: The v3.2 Discovery families (popover UI-136, combobox UI-138) project the
  completed 20-controller set past D-54's 30 KB ceiling (the current 18-controller set
  sits at 27.2 KB), so 30 KB would be renegotiated at the next controller — the
  repeated renegotiation D-36 and D-54 were created to end. 35 KB covers the planned set
  with durable headroom; the number only reaches a consumer who imports every controller.
- **Decided by**: Mirza Merdovic
- **Revisit when**: The combined set crosses 35 KB, or the D-10 warning rule fires twice
  on the combined row without a new controller accounting for the growth.
- **Issue**: UI-136, UI-138