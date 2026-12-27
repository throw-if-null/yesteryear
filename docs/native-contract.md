# Native markup contract

The native API is HTML that the consumer writes and the package stylesheet styles. A component whose behavior
HTML does not provide also has a controller, which follows [`controller-lifecycle.md`](controller-lifecycle.md).
[`DECISIONS.md`](../DECISIONS.md) D-01 defines the public contract: which classes, configuration attributes, state
and events it includes; D-38 draws its boundary: the classes, configuration attributes and custom properties a
component page's Classes and attributes table documents are public, undocumented selectors carry the `y2-__`
marker and may change in any release, and native and ARIA state is public by web standard.
[`component-inventory.md`](migration/component-inventory.md) section 3 maps each state hook
of the Base UI markup to its native replacement. The native API is the package's API since 1.0.0 (D-03); the 0.7
React line stays available from the `legacy` dist-tag.

## Unchanged from 0.7

The native API keeps these parts of 0.7 as they are (D-01):

- The cascade layer `y2`, which holds all package CSS. README's
  [Cascade layers and Tailwind](../README.md#cascade-layers-and-tailwind) says how to order it with the consumer's
  layers.
- The root styling in [`src/tokens/tokens.css`](../src/tokens/tokens.css): the text color, background, body font and
  line height of the root element. It uses `:where(:root)`, which has zero specificity, so a consumer rule on `html`
  overrides it.
- The palette attribute `data-palette`, with the values and defaults that README's
  [Use](../README.md#use) lists. The `data-theme` attribute of 1.x is gone: retro is the only theme
  ([D-39](decisions/D-39-retro-is-the-only-theme.md)), and its eight 80s pastel role values are the
  root tokens ([D-46](decisions/D-46-eight-role-palettes-and-three-built-ins.md)). The 2.x
  `data-mode` attribute and five palettes (`teal`, `blue`, `lavender`, `orange`, `brown`) are
  removed ([D-45](decisions/D-45-a-palette-is-the-only-color-axis.md)); the three built-ins are
  `pastel`, `zine` and `vaporwave`, each defining the eight roles and deriving the rest.
- The semantic token names that README's [Tokens and themes](../README.md#tokens-and-themes) lists.

## Custom events

A controller dispatches a `y2:` event only for a user-initiated transition the platform has no event for (D-01).
It dispatches the event on the component root after the state is applied, with `bubbles: true`,
`cancelable: false` and `composed: false`; a programmatic setter dispatches no event. The transitions the
platform has events for (`click`, `input`, `change`, `toggle`, `close`, `cancel`) stay native: a controller
dispatches no duplicate.

The name is `y2:<component>-<transition>` (D-24):

- `<component>` is the component's kebab-case name, the string its error-code prefix uses, for example `toggle`,
  `toggle-group`, `dropdown-menu`, `select` or `docked-panel`.
- `<transition>` is one lowercase word or a hyphenated phrase from this vocabulary:

| Transition | Fires when | Example |
|---|---|---|
| `change` | the controller applied new state it owns, as the native `change` event reports a form control's value | `y2:toggle-change`, `detail: { pressed: boolean }` |
| `close-request` | the user asks for a close the controller does not perform itself | `y2:docked-panel-close-request`, `detail: { reason: 'escape' }` |

`detail` is a flat object. For a `change`, its properties are the state names the handle exposes, in camelCase,
and carry the state after the transition. For a request, it names the gesture. A new transition kind is added to
this vocabulary first, never invented per component.

Each component page documents when its events fire and what their `detail` holds.

## After creation

A controller reads its markup when it is created. After that, changing the children, the labels, the selected values or the disabled state of a controlled component requires `destroy()` and a new `create*` call: the controller holds the elements it found, and a change in place leaves stale state. The documented exception is DropdownMenu, whose items are queried on every interaction: items may be added, removed, relabeled or disabled while the menu lives. A controller's documentation states what is specific to it.

A failed `create*` call changes nothing, so a validation error leaves no partial state to clean up.

## Component page template

Each native component has one documentation page in the native Storybook, `src/components/<family>/storybook/<Component>.mdx` beside its stories (the non-component pages, Tokens, Observability and Behavior, stay in `.storybook-native/`),
which `<Meta of={…} />` attaches to the component's stories. Copy the template below and replace each placeholder in
angle brackets. Leave out a section marked "Only" when it does not apply. Storybook's MDX does not render Markdown
tables, so write the table as an HTML `<table>`. Link to `DECISIONS.md`, the controller lifecycle and README for what
they define instead of restating it.

~~~markdown
# <Component>

<What the component is, in one sentence. Whether it has a controller.>

## Markup

```html
<The canonical markup a consumer copies: the smallest complete example, with every required part and
attribute.>
```

<One more example for each variant or option that changes the structure.>

## Classes and attributes

| Name | On | Values | Default | Owner |
|---|---|---|---|---|
| `y2-<component>` | `<element>` | | | consumer |

<One row for each class, configuration attribute, native or ARIA state and custom property the stylesheet
reads. Every documented one is public (D-38); an internal selector carries the `y2-__` marker and never
appears here. The owner is the consumer or the controller (D-01). Name the IDs and relationships
the consumer supplies, such as the target of `aria-labelledby`.>

## Accessible name and keyboard

<The role, and how the component gets its accessible name. Each key, what it does, and whether the browser or the
controller handles it.>

## Forms

<Only for a form control: the name and value it submits, reset, and validation.>

## Without JavaScript

<What works before the controller is created, or when its script does not load.>

## Controller

<Only for a component with a controller.>

- Import: `import { create<Component> } from '@throw-if-null/yesteryear'`, or from the
  `./components/<family>` subpath.
- `create<Component>(root, options)`: each option with its type, default and valid range.
- Each method of the handle, and what it changes.
- Each `y2:` event: when it fires, and the type of its `detail`.
- The attributes the controller adds.
- Each error code, with its category and the mistake that raises it.

The controller follows the native controller lifecycle (`docs/controller-lifecycle.md`).

## Browser caveats

<Behavior that differs between browsers at the browser floor, and each progressive enhancement with
its fallback. State the floor plainly by importing `browserFloor` from
`.storybook-native/browser-floor.ts`; a page never points a reader at a decision ID.>

## Migrating from 0.7

<The React usage and the markup that replaces it, side by side. Each 0.7 prop that has no native equivalent, and
what replaces it.>
~~~
