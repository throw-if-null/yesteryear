# D-57 Register controller listeners through the lifecycle door

- **Date**: 2026-12-26
- **Decision**: `lifecycle.listen(target, type, handler, options?)` is the only door controllers register event listeners through. It forwards `capture`, `passive` and `once`, and always binds the lifecycle's own signal, so `destroy()` removes every listener the controller added. architecture-check forbids a raw `addEventListener` in a family controller (`src/components/**/*.ts`, stories exempt; the crosscut is the home). The migration of the seventeen controllers is mechanical and behavior-identical. Component stylesheets additionally may carry no literal color values (`#hex`, `rgb()`/`rgba()`, `hsl()`/`hsla()`, `lab()`, `lch()`) outside a `var()` — the D-55 token discipline, now static.

  The 100-cycle stress test stays: timers, node leaks, positioning writes, cycle behavior and engine-truth remain its territory; the listener front-line moves to the static rule.
- **Reason**: In an agent-built codebase the wrong listener must be unwritable at authoring time: agents copy the API surface they see, not the rules they read; a forgotten `signal:` was writable, natural-looking, and cost a CI round-trip (the class-contract blind spot showed checks outside an agent's feedback path get skipped). The wrapper plus a trivial prohibition beats argument inspection (a foreign signal passes a shape check; the door guarantees the lifecycle's own by construction).
- **Revisit when**: A second resource class (window timers, observers) needs the same single-door treatment — a `lifecycle.timer()` earns its place the day a leak class appears — or an engine's abort-removal proves unreliable.
- **Decided by**: Mirza Merdovic
- **Issue**: Maintainer-approved architecture task (follows D-55's field convention).
