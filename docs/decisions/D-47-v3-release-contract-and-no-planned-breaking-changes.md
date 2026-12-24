# D-47 v3.0 release contract and no planned breaking changes

- **Date**: 2026-12-24
- **Decision**: v3.0 is a major version bump for the blog component suite. No existing 2.x contract is planned to
  break: existing public classes, controllers, tokens and exports stay unchanged, and existing markup remains valid.
  New families and their supporting tokens, styles and exports are additive. A breaking change to an existing 2.x
  contract requires its own decision; this decision does not authorize one. The v3.0 scope and deliverables live in
  GitHub Project 9, in the `v3.0 — Blog MVP` milestone and its mapped issues `UI-097` through `UI-125`. The release
  rules of D-03, D-40, D-45 and D-46 remain in force.
- **Reason**: The maintainer chose a major 3.0 release to mark the blog component suite while keeping existing 2.x
  consumers on a compatible upgrade path. The suite adds families and tokens beside the 2.x API, so a breaking
  cleanup would force migration work without serving the blog MVP. Recording the compatibility promise as a decision
  keeps future changes from treating the major bump as permission to repurpose existing public surfaces.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A v3.0 change needs to alter or remove an existing 2.x public class, controller, token or export,
  or the blog suite can no longer ship as an additive release.
- **Issue**: UI-097
