# Keyboard-first web interactions

Use this when a control opens a dialog, menu, disclosure, or more than one related action. Start with the behavior already available in the project. Preserve the real destination, current state, and keyboard conventions across a visual redesign.

| Need                                     | Choose                                                                                                 | Verify                                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Preview or decision that blocks the page | Existing modal primitive or native `<dialog>` opened with `showModal()` or a supported invoker command | Accessible title, sensible initial focus, focus stays within the modal, visible Close, Escape, focus returned to the opener                                        |
| Short command list with menu semantics   | Existing accessible menu primitive implementing the ARIA pattern                                       | Named trigger, expanded state, keyboard arrows move among commands, Enter selects, Escape closes and returns focus                                                 |
| Short list of ordinary links or buttons  | Disclosure or popover with semantic controls in the normal tab order                                   | Name and expanded state, predictable Tab order, dismissal and focus return when relevant. Use the menu pattern only if you provide its keyboard model              |
| One main action and related actions      | Split control built from the project's button and menu or disclosure                                   | The primary segment performs its task directly. The second opens alternatives and has its own name and visible focus. Both can be reached and activated separately |

For a modal with long text, consider focusing its heading or start of content so the reader starts at the top. A modal made with native `<dialog>` needs a name and an accessible way out. Opening it with only the `open` attribute creates a non-modal dialog. A dialog's accessible name comes from its title. Include a close control that a person can discover on a touch screen. [Chrome dialog guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/dialog) · [ARIA modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)

Menu items and ordinary links use different keyboard behaviors. If the project uses a menu primitive, retain its managed focus. If the UI shows normal links and buttons, retain their Tab behavior and use real controls. Give an adjacent chevron a contextual name such as “Markdown actions.” Keep text, pointer targets, and focus indicators distinct across adjacent segments. [ARIA menu button pattern](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/) · [Fluent split button](https://fluent2.microsoft.design/components/web/react/core/button/usage)

## Check compatibility and the real interaction

Read the [Chrome invoker guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/declarative-dialog-popover-control) and check [Baseline](https://web.dev/baseline) against the project's browser targets. If the project already has a reliable dialog or menu primitive, reuse it when it covers the interaction. A feature such as `commandfor` can enhance a native dialog while a small `showModal()` handler covers browsers without that feature. Add one opening path per browser. If you implement a fallback, try it as well as the enhanced path.

Test each trigger with Tab, activation keys, Escape, and pointer or touch. For modal focus, check the opening target and at least one Tab cycle. For menus, check keyboard navigation and one real command. Check the observable result, such as a downloaded file or copied content, as well as the fact that a menu opens. Report actual browsers run, and identify emulated touch or a simulated unsupported API as such.

## Try a split Markdown control

Open [the Markdown fixture](../assets/markdown-actions.html). It exports a fictional trail inspection as Markdown and uses a native dialog and a disclosure with normal Tab order.

1. Tab to **Markdown** and press Enter. Focus moves inside the preview. Press Escape and confirm focus returns to **Markdown**.
2. Tab to **Markdown actions** and open it. Tab to **Copy Markdown** or **Export Markdown**. Press Escape to close it and return to the disclosure. Verify Copy status and the downloaded file when testing the commands.
3. Try both controls at phone width with touch or touch emulation. For a browser check that simulates older invokers, remove `HTMLButtonElement.prototype.commandForElement` before loading the fixture. Then remove the opener’s `command` and `commandfor` attributes before pressing it, so the native path cannot mask a broken handler.
