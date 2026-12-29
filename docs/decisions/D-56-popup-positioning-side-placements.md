# D-56 Popup positioning: side placements for the Popover family

- **Date**: 2026-12-29
- **Decision**: The D-28 popup-positioning crosscut (`src/positioning/`) gains side placements
  additively, for the upcoming Popover family (UI-136):
  - The exported `PopupPlacement` stays the six vertical placements (`bottom`, `bottom-start`,
    `bottom-end`, `top`, `top-start`, `top-end`). The three existing families' public placement
    sets (`DropdownMenuPlacement`, `SelectPlacement`, `TooltipPlacement`) are aliases of it and
    therefore stay value-identical.
  - A new additive type `PopupSidePlacement` carries the six side placements (`left`,
    `left-start`, `left-end`, `right`, `right-start`, `right-end`), with the same start/center/end
    alignment convention on the cross axis and flip fallback to the other side.
  - `positionPopup` and `positionWithAnchor` widen the `placement` they accept internally to
    `PopupPlacement | PopupSidePlacement`, so a consumer that opts in (Popover) can anchor
    left/right without widening the three existing families' public option types.
  - Zero source change in `src/components/dropdown-menu`, `src/components/select` and
    `src/components/tooltip`: their public types, markup, CSS and tests are untouched.
  - The native CSS path (`anchor-positioning.ts`) declines side placements to the measured path:
    `positionWithAnchor` delegates to `positionPopup` when a side placement is requested, so
    `supportsAnchorPositioning()` keeps being read per open and the tether stays vertical-only.
- **Reason**: Widening `PopupPlacement` itself would silently widen three public option types
  (D-01 contract) whose component CSS is not built for side placements — a consumer passing
  `'left'` to `createSelect` would mis-render. Keeping the exported type narrow and widening only
  the crosscut's internal parameter is the additive route, and it leaves the three existing popups'
  rendered output unchanged (their public sets cannot name a side placement). The anchor path has
  no horizontal tether or position-try fallbacks in this decision's scope, so it declines side
  placements rather than half-supporting them.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A consumer needs a placement kind the crosscut does not define, or a budget
  crossing forced by the growth.
- **Issue**: UI-136