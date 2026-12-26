# D-58 Shorten the copy failure feedback

- **Date**: 2026-12-27
- **Decision**: The copy failure feedback reads `Failed` instead of D-49's `Copy failed`, refining D-49. The
  success feedback `Copied` is unchanged. The reasoning: parallel past-tense verbs, the Copy button names the
  action, and the live-region announcement follows the user's own click.
- **Decided by**: Mirza Merdovic
- **Revisit when**: a second feedback context makes the bare `Failed` ambiguous.
- **Issue**: the maintainer's review pass (follow D-55's field convention for non-issue decisions).
- **Refines**: D-49.