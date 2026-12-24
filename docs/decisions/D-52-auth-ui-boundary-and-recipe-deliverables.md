# D-52 Auth UI boundary and recipe deliverables

- **Date**: 2026-12-24
- **Decision**: Yesteryear's auth support is UI primitives and documented recipes only. The package ships no auth
  backend, session controller, token or credential storage, redirect helper, OAuth/WebAuthn implementation or
  provider SDK, and exports no composite auth families such as SignInForm, UserMenu or SignInScreen. The consuming
  blog app owns sessions, endpoints, storage, redirects, provider configuration, validation delivery and all
  security decisions. The same boundary applies to editor workflows: recipes demonstrate composition of primitives,
  never an exported editor shell or post form.
  - **Supported auth methods and surfaces.** v3.0 documents recipes for:
    - email + password sign-in, with generic error/loading states and optional app-owned "Remember me";
    - sign-up/registration (included even though the blog itself signs authors in another way), with name, email,
      password and confirmation, required/invalid states and optional invite-only note;
    - magic-link request, check-your-email confirmation and resend/expired error states;
    - OAuth GitHub and Google entry buttons with provider marks (`github`, `google` from D-51), accessible names
      and loading/error/cancel guidance; the app owns the redirect/provider flow;
    - passkey sign-in entry with unsupported/cancelled/error states; the app owns WebAuthn, and docs note the HTTPS
      secure-context requirement, conditional UI/autofill caveats and browser support;
    - forgot-password request, check-your-email state, and reset-password form with password confirmation and
      success/expired-token states;
    - account chrome: user/account menu, sign-out control, sign-out confirmation, and session loading/error states.
    Account settings page and public author profile are later backlog (UI-141/UI-142), not v3.0 deliverables.
  - **Primitives composed.** Auth recipes compose existing `Button`, `Input`, `InputGroup`, `Label`, `Text`,
    `Overline`, `Separator`, `Dialog`, `AlertDialog`, `DropdownMenu`, `Toast`, `Badge` and the icon markup of D-51
    with the v3 primitives `form-field`, `password-input`, `checkbox`, `radio-group`, `alert`, `avatar`, `spinner`
    and `progress` where a loading or form state calls for it. `password-input` is the only auth-related controller:
    it toggles input visibility/state and never reads, logs or persists the password value. User menus use the
    existing `createDropdownMenu`; sign-out confirmation uses `AlertDialog`/`Dialog` native form semantics and returns
    focus. Session loading/error, form loading/error and signed-in/signed-out states are presentational DOM states
    (classes, `hidden`, native/ARIA state and the documented Alert/Spinner markup) toggled by the app, not package
    controllers, timers or state machines.
  - **Editor recipe primitives.** Editor workflows compose `markdown-editor` (UI-121), `file-upload` (UI-120),
    `tag-input` (UI-119), `form-field` (UI-111), `cover-image` (UI-110), `progress` (UI-117), `spinner` (UI-118),
    `alert` (UI-115), `avatar` (UI-116) and icons (UI-105) with existing `Button`, `Input`, `Textarea`, `Select`,
    `Dialog`, `AlertDialog`, `Toast`, `Badge`, `Text`, `Overline`, `Separator` and `Label`. Save/autosave,
    publish/unpublish, unsaved-changes navigation, preview rendering and all network state remain app-owned.
  - **Recipe locations and documentation.** The recipe pages live in `.storybook-native/` as non-component pages,
    each with copyable HTML, links to component pages, app-owned boundary notes and stories with play functions:
    - `EditorRecipes.mdx` + `EditorRecipes.stories.ts` — post metadata, save/autosave status, publish/unpublish
      confirmation, unsaved-changes guard and preview;
    - `AuthRecipes.mdx` + `AuthRecipes.stories.ts` — the sign-in, sign-up, magic-link, OAuth, passkey, recovery and
      session state recipes;
    - `AccountRecipes.mdx` + `AccountRecipes.stories.ts` — user/account menu, sign-out control/confirmation and
      session loading/error states.
    `NON_COMPONENT_PAGES` in `scripts/docs-check.mjs` adds `EditorRecipes.mdx`, `AuthRecipes.mdx` and
    `AccountRecipes.mdx` beside `Tokens.mdx` and `Observability.mdx`, so the component page template is not applied
    to them; `scripts/scripts.test.mjs` covers the allowlist and that component pages still require the template.
    The pages use HTML tables and HTML code fences like every other documentation page. `.storybook-native/*.stories.ts`
    is already globbed, and every recipe story must pass the accessibility check.
  - **Consumer fixtures and verification.** Cross-family proof pages live in `testing/data/` and are served from the
    non-root `/ui/` mount by the existing consumer harness from built `dist/` with no bundler, no `src/` imports and
    no off-origin requests: `blog-editor.html` for editor recipes, `blog-auth.html` for sign-in/sign-up/recovery and
    `blog-account.html` for user menu, sign-out confirmation and session states. `testing/consumer.test.mjs` asserts
    the pages render, initialize only the documented controllers (`createMarkdownEditor`, `createFileUpload`,
    `createTagInput`, `createPasswordInput`, `createDropdownMenu`, `createAlertDialog`, etc.), keep native forms
    usable with scripts disabled, and pass the key interactions (validation/error state, password visibility toggle,
    publish/sign-out confirmation open/cancel/confirm/focus return, menu keyboard behavior, toolbar-to-preview update,
    loading/error state visibility). New assertions add entries to `testing/consumer.mutations.json`; the packed
    consumer proof in `testing/pack.test.mjs` accounts for any new export/fixture assertions in
    `testing/pack.mutations.json`. Recipe pages never become package exports.
  - **App wiring and security.** Examples use native HTML form semantics (`<form>`, `action`, `method`, `name`,
    `type="submit"`, `autocomplete`, native validation and server-side handling) and show app wiring only as
    framework-neutral optional HTML/JS snippets or story-local play-function glue. No React, HTMX, fetch or
    framework API is required by the package. The package never stores credentials or session data in
    `localStorage`, `sessionStorage`, cookies or IndexedDB, never logs password/token values, performs no fetch/XHR or
    redirect, and ships no global listeners or timers. Documentation recommends HTTPS/secure context for passkeys and
    OAuth, generic authentication error messages that do not reveal account existence, clearing password fields on
    failed flows and no secrets in markup. The app may submit natively, with HTMX or with fetch; the package stays
    out of that choice.
- **Reason**: Auth is where product and security policy diverge most between applications. Shipping UI primitives
  and copyable recipes keeps the design system framework-free, storage-free and network-free, avoids freezing one
  app's session model or provider integration into semver contract, and still gives authors accessible, tested
  screens for every requested method. Prioritising the recipes in `.storybook-native/` and cross-family fixtures
  proves the primitives compose in a real page without turning recipes into exported components.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A consumer repeatedly needs a shared auth interaction that cannot be expressed by the documented
  primitives and recipes, a recipe requires a package controller for native HTML behavior, or account settings and
  author-profile recipe issues (UI-141/UI-142) define surfaces outside this boundary.
- **Issue**: UI-102
