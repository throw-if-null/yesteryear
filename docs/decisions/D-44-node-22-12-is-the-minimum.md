# D-44 Node 22.12 is the minimum

- **Date**: 2026-12-21
- **Decision**: `engines.node` is `>=22.12.0`. Node 20 is no longer a supported runtime of this
  package, which narrows the support window D-03 states.
- **Reason**: Node 20 reached end of life in April 2026, so supporting it is dead weight: no
  consumer can expect fixes for it, and `vitest`'s own engine range already excludes it (the packed
  matrix on Node 20 reported `EBADENGINE` while still passing). Node 22 is in maintenance LTS until
  April 2027 and Node 24 is the active LTS, so the supported range stays two LTS lines wide. The
  runtime probes of the packed consumer test the declared range in CI, and a declared range that
  includes an end-of-life line is a promise nobody keeps.
- **Decided by**: Mirza Merdovic
- **Revisit when**: Node 22 reaches its end of life, or a consumer needs an older runtime.
- **Issue**: none: maintainer ruling in session, 2026-12-21
