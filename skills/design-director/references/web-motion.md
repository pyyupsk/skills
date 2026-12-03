# Motion that explains a product

Use for interface feedback, product demonstrations, timelines, or motion linked to reading and scrolling. Start from a useful still. Motion should reveal which action changed what, where a state moved, or how a process unfolds.

## Write the sequence first

Name the trigger, origin, visible change, outcome, and reset. Use the project’s real product task to choose the sequence. On a store, a tracking demo can move from a delivery step to its updated status. In a learning tool, a worked example can reveal the next step and hold the result. In a dashboard, a change can connect a filter to the affected values. A loop needs a reset with no leftover highlight or flash. A motion preference must leave content and actions available.

Agree on tone and speed when motion is a deliverable the user will judge. Reuse timing tokens and an approved curve. For an ordinary transition that has no preferred timing, start with a short ease-out for entrances and feedback. Use easing for fixed choreography and a spring when a control needs to respond to a gesture or a mid-flight change of direction. Adjust for distance, legibility, and repeated use. Treat timing ranges as trials, then watch and measure the result. [Motion transitions](https://motion.dev/docs/react-transitions) · [UI Animation Polish](https://raw.githubusercontent.com/hasanify/ui-animation-polish/main/README.md)

## Pick the smallest tool for the sequence

| Job                                                               | Implementation                                                                                                                                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover, focus feedback, or a discrete change between states        | CSS transitions with named properties and the project's timings                                                                                                              |
| A few ordered steps with explicit pause, cancellation, or restart | Web Animations API for a small local sequence, or the project's animation library                                                                                            |
| Several coordinated elements or repeatable sequences              | A scoped GSAP timeline. Label semantic beats like `depart` and `arrive`, align related tweens to the same label, and give the result a reading hold                          |
| Scroll reveals or progress tied to scrolling                      | Prefer CSS scroll-driven animation when it fits the browser targets. Use ScrollTrigger when several state changes need explicit orchestration or the project already uses it |
| A rendered scene or ornamental backdrop                           | Use a still or a lightweight CSS effect first. Add Canvas, WebGL, or a shader when the scene needs it and measure the cost separately                                        |

For ScrollTrigger, choose the correct scroller and start/end points. Use scrub only if progress genuinely follows scrolling. Use pin sparingly, check geometry after responsive changes and font or image loading, and turn off development markers before shipping. Preserve ordinary document flow and a useful static state for reduced motion or unsupported browsers. [Chrome scroll progress](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-atoms/scroll-progress-indicator) · [Chrome scrollytelling](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/scrollytelling) · [GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)

## Use GSAP inside a component's lifecycle

- Use `to()` when the current state is the start and `fromTo()` when both endpoints are deliberate. Keep the semantic DOM visible in its resting state. Scope selectors and use timeline labels for overlapping beats. Use `gsap.utils.clamp()` or `mapRange()` when adapting continuous inputs and reuse the same mapping in related elements.
- Register only the plugins used. Choose plugins for a real behavior such as Flip for reordering between layouts or ScrollTrigger for scroll coordination.
- For React, scope selectors with `useGSAP()` and use `contextSafe()` for callbacks that create animations after setup. For Vue, Svelte, or vanilla, start after the elements mount and revert a scoped `gsap.context()` on cleanup. Tear down observers, listeners, timers, and triggers you own. Run animated and reduced-motion branches with `gsap.matchMedia()` when using GSAP, and revert it on cleanup.
- Give one mechanism ownership of each animated property. Prefer translating or fading already-laid-out content. Batch layout reads before writes and avoid React state updates every frame. Enable `will-change` only after a trace shows it helps, and stop loops when they are offscreen or when the user pauses them. [GSAP Core](https://gsap.com/docs/v3/GSAP/) · [Timeline](https://gsap.com/docs/v3/GSAP/Timeline/) · [GSAP React](https://gsap.com/resources/React/) · [GSAP utilities](https://gsap.com/docs/v3/GSAP/UtilityMethods/) · [Web animation performance](https://web.dev/articles/animations-guide)

## Verify stop behavior and the still

Capture the starting pose, the important transition frame, and the readable result. Observe at normal speed and slow down to diagnose flashes or ordering. Exercise rapid activation, pause, repeated laps, reduced motion at load and after the page is open, and navigation or teardown. Check narrow and wide layouts and inspect a performance trace before making an FPS claim. Automatically moving content that runs alongside other content may require Pause, Stop, or Hide controls. [WCAG pause, stop, hide](https://www.w3.org/TR/WCAG22/#pause-stop-hide)

Try the [sample order tracking fixture](../assets/order-tracking.html). It uses synthetic data and is a standalone exercise. The still shows the delivery steps and current status. **Play demo** cycles through steps and updates the order status after each transition. **Pause demo** stops the track and leaves the current status readable. Move the demo offscreen and back while it plays, and enable Reduce Motion during playback. The fixture uses the Web Animations API and runs locally with no animation library.
