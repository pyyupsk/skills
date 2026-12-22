---
name: motion-curves
description: Pick the speed curve (easing or spring) of a motion with the user before building it - the easings.net curves, `cruise` (slow start, steady middle, slow end) and real springs - and get it as CSS cubic-bezier or linear(), Tailwind, Web Animations, GSAP, Remotion, Motion (Framer Motion), react-spring or a JS function. A companion to motion-graphics and site-recorder, which make the video while this picks the curve. Also covers duration by distance, prefers-reduced-motion and design-system tokens (Material 3, Carbon). Load this whenever you are about to make anything move that the user will see as part of the result - a scroll recording, a video, a Remotion composition, a hero or page transition, a slide, a reveal, a loop, a GSAP timeline, a CSS animation, a spring - even if the user never says "easing" or "curve". Also use when the user says "ease", "easing", "curve", "spring", "bounce", "ช้าตอนแรก", "ช้าตอนจบ", "ความเร็ว animation", "ขยับลื่นๆ", "motion feel", or pastes easings.net.
license: MIT
compatibility: curves.js is plain JavaScript with no dependencies. It runs in any browser or in Node.js.
---

# Motion curves

The curve decides how a motion feels more than its length does. Pick it with the user before you write the animation, not after they see a stiff one. Real objects speed up and slow down ("slow in, slow out"), so almost nothing that starts and stops uses `linear`.

`curves.js` in this folder has no dependencies. It gives every easings.net curve as a function and as cubic-bezier, `cruise`, `spring`, a CSS `linear()` builder and speed bars. `node curves.js` runs a self-check and prints the bars of every curve. Import it, or copy the one function you need into the project.

## When to ask

Ask when the motion is part of what the user will judge: a video, a scroll recording, a hero entrance, a page or route transition, a slide or carousel move, a reveal on scroll, a loop, a logo animation.

Do not ask when:

- The motion is small UI feedback: hover, press, focus, a toggle, a tooltip, anything under about 250 ms. Use the defaults below and say which you used in one line.
- The user named a curve, pasted an easings.net link, or gave cubic-bezier or spring values. Use them.
- The project already has motion tokens (a design system, a tokens file, `motion.md`). Use them, and map them with the token table below.
- The user already picked a curve for this kind of motion. Reuse it.

Ask once per project or per kind of motion. Write the choice where the project keeps its motion settings (a tokens file, `motion.md`, the README). Ask again only for a new kind of motion.

## How to ask

Use the question tool with one question and 3 or 4 options. Show the feel as speed bars, where tall is fast. Get the bars from `speedBars(curve)`. Put the option that fits the motion first and mark it recommended. Example for a scroll or a camera move:

| Option                         | Speed         | Feels like                                                          |
| ------------------------------ | ------------- | ------------------------------------------------------------------- |
| Cruise (recommended)           | `▂▅███████▅▂` | Speeds up gently, steady, slows before it stops. A person scrolling |
| Smooth in-out (easeInOutSine)  | `▂▄▆▇███▇▆▄▂` | Soft at both ends, no steady part. Calm                             |
| Strong in-out (easeInOutQuart) | `▁▁▂▃▅█▅▃▂▁▁` | Holds, then a fast middle, then settles. Dramatic                   |
| Linear                         | `███████████` | One speed. Only for loops, marquees and tickers                     |

For something that arrives (a card, a heading, a panel), offer the out curves first: `easeOutQuart`, `easeOutExpo`, `easeOutBack` (a small overshoot), or a spring with `bounce: 0.2`. For something that leaves, offer `easeInQuart` or `easeInSine`, and keep it shorter than the arrival.

## Defaults

| Motion                                                      | Curve                                                     | Typical length    |
| ----------------------------------------------------------- | --------------------------------------------------------- | ----------------- |
| Scroll through a page, a camera pan, a long move            | `cruise(0.25)`                                            | 1.2 to 2 s        |
| Something arrives on screen                                 | `easeOutQuart` or `easeOutExpo`                           | 400 to 800 ms     |
| Something leaves                                            | `easeInQuart`                                             | 200 to 400 ms     |
| Something moves from A to B on screen                       | `easeInOutCubic`                                          | 400 to 700 ms     |
| A playful arrival (a badge, a sticker)                      | `easeOutBack` or `spring({ duration: 0.5, bounce: 0.3 })` | 400 to 600 ms     |
| Drag release, swipe, a sheet, a toggle the user can reverse | `spring({ duration: 0.4, bounce: 0.15 })`                 | set by the spring |
| Hover, press, small state change                            | `easeOutQuad`                                             | 120 to 200 ms     |
| A loop, a marquee, a progress fill                          | `linear`                                                  | any               |

Avoid an ease-in curve for anything that ends on a stop the eye follows: it hits full speed at the end and looks like a cut. Avoid `linear` for a move that starts and stops.

## Duration by distance

A bigger move needs more time, but not in proportion: twice the distance is not twice the time. Use these steps (from the Material 3 and Carbon duration tokens):

| Change                                              | Length        |
| --------------------------------------------------- | ------------- |
| Icon, toggle, fade, color                           | 70 to 150 ms  |
| Small move or expand (a menu, a chip, under 100 px) | 150 to 250 ms |
| Medium move (a card, a toast, a dialog)             | 250 to 400 ms |
| Large move (a side panel, a full-screen change)     | 400 to 600 ms |
| Background dim, a long hero or camera move          | 700 ms to 2 s |

Exits take about two thirds of the matching entrance. Motion the user triggers many times a day stays at the short end. Video and scroll recordings are the exception: the viewer only watches, so they take the long end.

## Springs or curves

Use a spring when the motion responds to the user and can change mid-flight: a drag release, a swipe, a sheet, a toggle pressed twice fast. A spring keeps its speed when it is interrupted and carries the speed of the finger (`velocity`). A curve restarts from zero speed and jerks.

Use a curve when the length is fixed and other things line up with it: a video beat, a timeline, a scroll recording, a stagger.

`spring()` takes one of three forms. All give the same kind of function, plus `.duration` (seconds until it stays within 0.1% of the end), `.stiffness`, `.damping` and `.mass`:

```js
spring({ duration: 0.4, bounce: 0.2 }); // easiest: SwiftUI style. bounce 0 = no overshoot, 0.3 = clear bounce
spring({ stiffness: 700, dampingRatio: 0.9 }); // Material 3 and Jetpack Compose tokens
spring({ stiffness: 170, damping: 26, mass: 1 }); // raw physics, as in Remotion, Motion, react-spring
```

## Use it in code

| Where                  | Easings.net curve                                                                                                                  | Cruise                                                      | Spring `s = spring({...})`                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------- |
| CSS                    | `cssEase('easeOutQuart')` gives `cubic-bezier(...)`                                                                                | `toCssLinear(cruise(0.25))`                                 | `toCssLinear(s, 60)` with `transition-duration: ${s.duration}s` |
| Tailwind v4            | `ease-[cubic-bezier(0.25,1,0.5,1)]`                                                                                                | `@theme { --ease-cruise: linear(...) }`, then `ease-cruise` | same `@theme` way                                               |
| Web Animations API     | `easing: cssEase(name)`                                                                                                            | `easing: toCssLinear(cruise())`                             | `easing: toCssLinear(s, 60), duration: s.duration * 1000`       |
| GSAP 3                 | `power1` Quad, `power2` Cubic, `power3` Quart, `power4` Quint, `expo`, `sine`, `circ`, `back`, each with `.in` / `.out` / `.inOut` | `ease: cruise(0.25)` (GSAP takes a function)                | `ease: s, duration: s.duration`                                 |
| Remotion               | `interpolate(frame, [0, 30], [0, 1], { easing: Easing.bezier(...bezier(name)) })`                                                  | `easing: cruise(0.25)`                                      | `spring({ frame, fps, config: { stiffness, damping, mass } })`  |
| Motion (Framer Motion) | `ease: bezier(name)` (an array)                                                                                                    | `ease: cruise(0.25)`                                        | `transition: { type: 'spring', stiffness, damping, mass }`      |
| react-spring           | `config: { duration: 600, easing: ease[name] }`                                                                                    | `config: { duration: 1500, easing: cruise(0.25) }`          | `config: { tension: stiffness, friction: damping, mass }`       |
| JS, canvas, shaders    | `ease[name](t)`                                                                                                                    | `cruise(0.25)(t)`                                           | `s(t)`, with `t` from 0 to 1 over `s.duration`                  |

Notes:

- `cruise(ramp)`: `ramp` is the share of the move spent speeding up, and again slowing down. `0.25` is a quarter each way. `0.1` reaches speed fast. `0.5` has no steady part. No cubic-bezier can draw a steady middle, so CSS needs `linear()`.
- Tailwind arbitrary values break on spaces. Put a `linear()` value in `@theme` as a `--ease-*` variable instead of `ease-[...]`.
- GSAP: to reuse a cubic-bezier by name, `gsap.registerPlugin(CustomEase)` from `gsap/CustomEase`, then `CustomEase.create('out-quart', '0.25,1,0.5,1')`. All GSAP plugins are free.
- Motion also takes `{ type: 'spring', visualDuration, bounce }`. Its `bounce` matches ours, but its `visualDuration` is not the same number as our `duration`. To get the same spring everywhere, pass `stiffness`, `damping` and `mass` from `s`.
- Remotion treats any spring with a damping ratio above 1 as exactly 1. So `damping: 200` in Remotion is a fast stop with no bounce, while true physics (ours, Motion, react-spring) makes it a slow crawl. Stay at `dampingRatio` 1 or below, or use `bounce` 0 or more, and the libraries agree. To fit a Remotion spring into a set length, pass `durationInFrames`.
- A bouncy spring as `linear()` needs about 60 steps, or the bounce looks flat.

## Design-system tokens

When the project uses one of these, keep its token in the code. Use the nearest curve only to show speed bars.

| Token                            | cubic-bezier                         | Nearest here           |
| -------------------------------- | ------------------------------------ | ---------------------- |
| Material 3 standard              | `0.2, 0, 0, 1`                       | `easeOutCubic` (loose) |
| Material 3 standard decelerate   | `0, 0, 0, 1`                         | `easeOutCirc`          |
| Material 3 standard accelerate   | `0.3, 0, 1, 1`                       | `easeInSine`           |
| Material 3 emphasized decelerate | `0.05, 0.7, 0.1, 1`                  | `easeOutExpo` (loose)  |
| Material 3 emphasized accelerate | `0.3, 0, 0.8, 0.15`                  | `easeInCubic`          |
| Carbon productive entrance       | `0, 0, 0.38, 0.9`                    | `easeOutQuad`          |
| Carbon expressive entrance       | `0, 0, 0.3, 1`                       | `easeOutCubic`         |
| Carbon exit (both)               | `0.2, 0, 1, 0.9` / `0.4, 0.14, 1, 1` | `easeInSine`           |
| Tailwind `ease-out`              | `0, 0, 0.2, 1`                       | `easeOutCubic`         |
| CSS `ease-out`                   | `0, 0, 0.58, 1`                      | `easeOutSine`          |

Material 3 springs, as `dampingRatio` / `stiffness`. Pass them as `spring({ stiffness, dampingRatio })`:

| Spring                              | Fast       | Default   | Slow      |
| ----------------------------------- | ---------- | --------- | --------- |
| Standard spatial (position, size)   | 0.9 / 1400 | 0.9 / 700 | 0.9 / 300 |
| Expressive spatial                  | 0.6 / 800  | 0.8 / 380 | 0.8 / 200 |
| Effects (color, opacity), both sets | 1 / 3800   | 1 / 1600  | 1 / 800   |

## Reduced motion

When the user's system asks for reduced motion, replace large moves, zooms, parallax and auto-scroll with a short fade (about 150 ms) or no animation. Keep fades and color changes. Never put information only in motion.

```css
@media (prefers-reduced-motion: reduce) {
  .hero {
    animation: fade-in 150ms ease-out;
  }
}
```

In JS, check `matchMedia('(prefers-reduced-motion: reduce)').matches`. In Motion, use `<MotionConfig reducedMotion="user">` or `useReducedMotion()`. In GSAP, use `gsap.matchMedia()`. Rendered videos and recordings do not need this, because they do not run in the viewer's UI.

## Check it

Before you hand it over, look at the motion at full speed and at a quarter speed (slow the clock, or step frames in Remotion Studio). A good curve has no frame where the object jumps, and it settles before it stops. Interrupt a spring mid-flight and check that it turns without a jerk.

If other skills are installed: put the chosen curves in the motion tokens of `motion-graphics`, and pass `--ease <name>` (or `--ease cruise --ramp 0.25`) to `site-recorder`.

## Sources

easings.net, MDN `linear()` (Baseline since December 2023), Material 3 motion tokens (material-web `_md-sys-motion.scss`), Carbon motion, Apple HIG motion and SwiftUI `Spring(duration:bounce:)`, Remotion `spring()`, Motion spring source, react-spring presets, GSAP eases and CustomEase.
