# Native controller lifecycle

A controller adds a component's behavior to markup that is already on the page. Every native controller
follows the lifecycle on this page, and each controller's tests check it. A component's documentation links
here and adds what is specific to it, in the sections of the
[component page template](native-contract.md#component-page-template). [`native-contract.md`](native-contract.md)
also says what the native API keeps from 0.7.

## Importing

Importing a native module changes nothing: it reads no DOM, adds no listener and sets no global. A controller
exists only after a `create*` call.

## Creating a controller

A component's `create*` function takes the component's root element and returns a handle that controls it.

`create*` checks the element, the parts the component requires and the options before it changes the DOM. If a
check fails, it raises a `YesteryearError` and leaves the markup as it was:

| Mistake | `category` |
|---|---|
| The element, or a part the component requires, is missing or wrong. | `invalid-markup` |
| An option is out of range. | `invalid-argument` |
| The element already has a controller of this component. | `invalid-state` |

`YesteryearError` is exported by the native entry. Its declaration in
[`src/yesteryear-error/yesteryear-error.ts`](../src/yesteryear-error/yesteryear-error.ts) documents `category`, `code` and `message`.

## One controller per element

A controller marks its root element. A second `create*` of the same component on a marked element raises
`invalid-state`, and the first handle keeps control.

The mark is a property of the element object, not an attribute, so it is not part of the HTML. Neither a copy
made by `cloneNode()` nor an element parsed from HTML (by `innerHTML`, from a server response or from a restored
history snapshot) has a mark or a controller. Call `create*` on it.

## Destroying a controller

`destroy()` removes everything the controller added: its listeners, its timers, its positioning subscriptions,
the attributes it added and the mark. Call it before you remove the element from the page.

- A second `destroy()` does nothing.
- After `destroy()`, every other method and property of the handle raises `invalid-state`.
- After `destroy()`, `create*` on the same element returns a new handle. The old handle stays destroyed.

## Realms

A controller accepts an element from any same-origin document or shadow root: an element of a same-origin
iframe, or one inside a shadow root. It uses that element's own document and window for everything it does
around the element: its listeners, the viewport it measures and positions in, the active element it tracks,
the focus it returns, its timers, and the nodes and events it creates.

A document whose window is missing or inaccessible is not supported: a cross-origin frame's document, or a
detached one such as `document.implementation.createHTMLDocument()` returns. A controller raises
`invalid-markup` `yesteryear/unsupported-realm` for it before it changes anything. Template content belongs
to such a detached document: insert it into the page first, then create the controller. A detached tree that
the target document owns, such as a `<div>` the consumer fills with `innerHTML` before inserting it, is
supported.

## Listeners outside the element

A controller adds a listener to the element's `document` or `window` only while its popup is open, and removes
it when the popup closes or the controller is destroyed. No controller keeps a listener for the life of the
page, and no controller installs a global error handler or writes to the console.

## Listeners

A controller registers every event listener through `lifecycle.listen(target, type, handler, options?)`. The
call forwards `capture`, `passive` and `once`, and always binds the lifecycle's own signal, so `destroy()`
removes every listener the controller added. architecture-check forbids a raw `addEventListener` in a family
controller (D-57), so the forgotten `signal:` is unwritable. `destroy()` still aborts everything at once.
