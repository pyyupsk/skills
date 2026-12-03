# Design reference library

Read the design notes here first. They describe each pattern and how to use it. Follow the public documentation, README, or live example when you need more detail. A page marked **Page summary** provides an overview. It may need a browser to inspect interactive examples.

| Design question                                      | Start with                                                                                                                                                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How should I organize tokens and component states?   | [Atlassian foundations](https://atlassian.design/foundations/) · [Radix accessibility](https://www.radix-ui.com/primitives/docs/overview/accessibility)                                                     |
| How do I make the product the focus?                 | [Stageshow examples and framing](https://benji.org/stageshow) · [Refactoring UI](https://www.refactoringui.com/)                                                                                            |
| How do I make a highlight read as part of a surface? | [CSS gradients](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/gradient/linear-gradient) · [CSS masks](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/mask-image) |
| How do I show where information flows?               | [Diagram Design examples](https://diagramdesign.dev/)                                                                                                                                                       |
| How should a menu respond to motion and a keyboard?  | [UI Animation Polish README](https://raw.githubusercontent.com/hasanify/ui-animation-polish/main/README.md) · [ARIA Menu Button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/)                     |
| How do I check type roles and fallback?              | [Zero Slop Design](https://zeroslop.design/) · [Web font loading](https://web.dev/articles/optimize-webfont-loading)                                                                                        |

## 1. Design systems

Atlassian and Nord document decisions and states. Blank presents monochrome product surfaces, Untitled UI shows variants, and Radix separates behavior from visual styling.

Use role-based tokens and exercise component states together. Borrow the separation of surface, edge and foreground when working in monochrome.

| Follow-up source                                                                       | Access at review |
| -------------------------------------------------------------------------------------- | ---------------- |
| [Atlassian](https://atlassian.design/foundations/)                                     | Read             |
| [Blank](https://useblank.design/)                                                      | Read             |
| [Untitled UI](https://www.untitledui.com/react)                                        | Read             |
| [Radix](https://www.radix-ui.com/primitives/docs/overview/introduction)                | Read             |
| [Nord](https://nordhealth.design/)                                                     | Read             |
| [Atlassian tokens](https://atlassian.design/foundations/tokens/)                       | Page summary     |
| [Nord principles](https://nordhealth.design/principles/)                               | Read             |
| [Radix accessibility](https://www.radix-ui.com/primitives/docs/overview/accessibility) | Read             |

## 2. Design-engineer sites

Stageshow exposes interactions. SPEC-01 gives controls physical coherence with shared labels, aligned grids and restrained surfaces. Canvas emphasizes one recognizable object.

Use one recognizable focal point on an acquisition page, and a shared alignment system for dense controls.

| Follow-up source                         | Access at review |
| ---------------------------------------- | ---------------- |
| [Stageshow](https://benji.org/stageshow) | Read             |
| [Libraries](https://libraries.dev/)      | Read             |
| [SPEC-01](https://spec-01.vercel.app/)   | Page summary     |
| [Canvas](https://getcanvas.cc/)          | Page summary     |
| [HUMAN.md](https://www.human-md.ai/)     | Read             |

## 3. MCP for designers

Figma and Paper bridge components and variables into implementation. 21st.dev and UX Pilot speed exploration. Velox provides reusable references.

Pull actual component names, variants and variables into the brief. Treat design integrations as access to context and verify what the running product does.

| Follow-up source                                                 | Access at review |
| ---------------------------------------------------------------- | ---------------- |
| [Figma MCP](https://developers.figma.com/docs/figma-mcp-server/) | Read             |
| [21st.dev](https://21st.dev/)                                    | Read             |
| [UX Pilot](https://uxpilot.ai/mcp)                               | Read             |
| [Paper MCP](https://paper.design/docs/mcp)                       | Read             |
| [Velox homepage](https://veloxthemes.com/)                       | Read             |

## 4. Website inspiration

Curated, Gallereee, Dark.Design, Recent and CTA Gallery offer different reference axes, including tone, hierarchy and actions.

Compare landing sections by their task. Inspect the original page when choosing a CTA pattern or section order.

| Follow-up source                        | Access at review |
| --------------------------------------- | ---------------- |
| [Curated](https://www.curated.design/)  | Read             |
| [Gallereee](https://www.gallereee.com/) | Read             |
| [Dark.Design](https://www.dark.design/) | Read             |
| [Recent](https://recent.design/)        | Page summary     |
| [CTA Gallery](https://cta.gallery/)     | Read             |

## 5. Metallic gradient

A broad gradient establishes the surface. A narrower band follows the contour and simulates reflected light. A diffuse glow outside the contour suggests spill. For a flat UI panel, a CSS gradient and mask can give the edge its own highlight layer.

Separate base material, reflected edge, and diffuse spill. Check whether the surface works when the reflection is paused and whether foreground text survives the brightest frame.

| Follow-up source                                                                                       | Access at review |
| ------------------------------------------------------------------------------------------------------ | ---------------- |
| [Adobe effects reference mirror](https://ae-scripting.docsforadobe.dev/matchnames/effects/firstparty/) | Read             |

## 6. Diagram Design

Diagram Design uses distinct layouts for architecture, data, and editorial explanations. Its examples show how direction, labels, and shared typography carry a product’s visual identity into a diagram.

Choose the visual grammar from the question: flow for inputs and outputs, timeline for sequence, and a chart for quantitative comparison.

| Follow-up source                             | Access at review |
| -------------------------------------------- | ---------------- |
| [Diagram Design](https://diagramdesign.dev/) | Read             |

## 7. Motion and 3D tools

Unicorn Studio, ShaderGradient, Blender, Paper Shaders, Motion, Jitter and more solve different layers. An effect should solve one problem in the composition, such as making a flow visible or adding material depth.

Give an ambient effect one visual role. Prototype the static composition first and compare the runtime cost to the benefit.

| Follow-up source                                                                     | Access at review |
| ------------------------------------------------------------------------------------ | ---------------- |
| [Unicorn Studio](https://www.unicorn.studio/)                                        | Page summary     |
| [ShaderGradient](https://www.shadergradient.co/)                                     | Page summary     |
| [Blender MCP](https://raw.githubusercontent.com/ahujasid/blender-mcp/main/README.md) | Read             |
| [Vanta](https://raw.githubusercontent.com/tengbao/vanta/master/README.md)            | Read             |
| [Paper Shaders](https://shaders.paper.design/)                                       | Page summary     |
| [Motion](https://motion.dev/docs/react-transitions)                                  | Read             |
| [Jitter](https://jitter.video/)                                                      | Read             |
| [fffuel](https://fffuel.co/)                                                         | Read             |
| [Haikei](https://haikei.app/)                                                        | Read             |
| [COBE](https://cobe.vercel.app/)                                                     | Read             |
| [CSS animation performance](https://web.dev/articles/animations-guide)               | Read             |

## 8. Motion design workflow

ScrollTrigger and Three cover orchestration, Design Engineering covers interaction timing, and Refactoring UI and interface guidelines cover visual and interaction QA.

Pick tools by scope: timeline orchestration, gesture feedback, or layout inspection. Test interruptions and reduced motion separately from the storyboard.

| Follow-up source                                                                                  | Access at review |
| ------------------------------------------------------------------------------------------------- | ---------------- |
| [GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)                             | Read             |
| [Design Engineering](https://emilkowal.ski/skill)                                                 | Read             |
| [Three Scroll Worlds](https://raw.githubusercontent.com/MengTo/Skills/main/README.md)             | Read             |
| [Refactoring UI](https://www.refactoringui.com/)                                                  | Read             |
| [Motion Design](https://raw.githubusercontent.com/LottieFiles/motion-design-skill/main/README.md) | Read             |
| [Frontend Slides](https://raw.githubusercontent.com/zarazhangrui/frontend-slides/main/README.md)  | Read             |
| [Shader Dev](https://github.com/MiniMax-AI/skills)                                                | Read             |
| [Web Interface Guidelines](https://vercel.com/design/guidelines)                                  | Read             |
| [Craftwork](https://craftwork.design/skill/)                                                      | Read             |
| [Animation for interfaces](https://animations.dev/)                                               | Read             |
| [Design Engineering skill](https://emilkowal.ski/skill)                                           | Read             |

## 9. Animation Polish

The UI Animation Polish README recommends ease-out entrances and 150–250ms for popovers as a starting range. Actual responsiveness also depends on when the popup becomes usable and focus lands.

Use short menu timing as a comparison point. Measure actual response, opening completion and focus return before adjusting the curve.

| Follow-up source                                                                                     | Access at review |
| ---------------------------------------------------------------------------------------------------- | ---------------- |
| [UI Animation Polish](https://raw.githubusercontent.com/hasanify/ui-animation-polish/main/README.md) | Read             |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/)                                                            | Read             |
| [ARIA Menu Button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/)                            | Read             |
| [Fluent Button](https://fluent2.microsoft.design/components/web/react/core/button/usage)             | Read             |
| [Base UI Menu](https://base-ui.com/react/components/menu)                                            | Read             |
| [Base UI Dialog](https://base-ui.com/react/components/dialog)                                        | Read             |
| [Base UI split pattern](https://base-ui.com/react/components/menu#split-button)                      | Read             |

## 10. A font name is not a font file

Define a text role by its actual font file or family, weight, size, line height, and fallback. Record those choices so they can be checked in the browser.

Verify font files, loaded weights, roles and fallback at the real viewport. Compare the same strings before changing typefaces.

| Follow-up source                                                      | Access at review |
| --------------------------------------------------------------------- | ---------------- |
| [Zero Slop](https://zeroslop.design/)                                 | Read             |
| [CSS font loading](https://web.dev/articles/optimize-webfont-loading) | Read             |

## 11. Coding fonts

Monoid, JetBrains Mono, Martian Mono, Maple Mono and others optimize different widths, character shapes and ligatures.

Test identifiers and tabular numbers for shape, width and recognition. Evaluate code-specific ligatures and italics only where they support the task.

| Follow-up source                                               | Access at review |
| -------------------------------------------------------------- | ---------------- |
| [JetBrains Mono](https://www.jetbrains.com/lp/mono/)           | Read             |
| [Victor Mono](https://rubjo.github.io/victor-mono/)            | Page summary     |
| [Programming Fonts](https://www.programmingfonts.org/)         | Read             |
| [Maple Mono](https://font.subf.dev/)                           | Page summary     |
| [Martian Mono](https://evilmartians.com/products/martian-mono) | Read             |
| [Monoid](https://larsenwork.com/monoid/)                       | Read             |
| [Mononoki](https://madmalik.github.io/mononoki/)               | Read             |

## 12. Icon libraries

Icon libraries use grids, stroke widths, and distinct styles to give related symbols consistent visual weight. Compare the actual glyphs at the sizes you will ship.

Maintain a grid, optical size and stroke language. Label ambiguous actions and name icon-only controls accessibly.

| Follow-up source                                   | Access at review |
| -------------------------------------------------- | ---------------- |
| [Neat Icons](https://neaticons.com/)               | Read             |
| [Doo Icons](https://dooicons.vercel.app/)          | Page summary     |
| [Majesticons](https://www.majesticons.com/)        | Read             |
| [Gravity UI](https://gravity-ui.com/icons)         | Page summary     |
| [Pictogrammers](https://pictogrammers.com/)        | Read             |
| [Humbleicons](https://humbleicons.com/)            | Read             |
| [Bootstrap Icons](https://icons.getbootstrap.com/) | Read             |
| [Vectopus](https://www.vectopus.com/)              | Read             |

## 13. Free UI libraries

coss ui, Rare UI, Liveline, Bklit UI and UploadCN show how component examples and data-rich charts communicate states.

Pick a chart or component by the data question and the states it has to support. Check that hover-only information has a touch or keyboard path.

| Follow-up source                                                       | Access at review |
| ---------------------------------------------------------------------- | ---------------- |
| [coss ui](https://devl.dev/)                                           | Read             |
| [Liveline](https://benji.org/liveline)                                 | Read             |
| [Bklit UI](https://bklit.com/charts/radial-chart)                      | Read             |
| [UploadCN](https://uploadcn.dev/examples)                              | Read             |
| [Data visualization](https://www.datawrapper.de/blog/colorblind-check) | Read             |

## 14. Interaction and visual direction

Evil Buttons focuses on interactions, Hallmark on art direction, Diagram Design on explanation, and Bot Prompts on tooling.

Take an interaction or asset workflow as a reference. Keep brand and functional decisions grounded in the product.

| Follow-up source                         | Access at review |
| ---------------------------------------- | ---------------- |
| [Evil Buttons](https://evilbuttons.com/) | Page summary     |
| [Hallmark](https://usehallmark.com/)     | Read             |
| [Bot Prompts](https://botprompts.fyi/)   | Read             |

## 15. Loading, forms, and product demos

Loading UI isolates progress states, FormSCN shows form structure, and Remocn Studio uses its product to demonstrate the result.

Prototype loading, empty and error independently. Use product-specific examples to explain what happens next.

| Follow-up source                                  | Access at review |
| ------------------------------------------------- | ---------------- |
| [Loading UI](https://www.loading-ui.com/)         | Read             |
| [drawably](https://github.com/danielwh2/drawably) | Read             |
| [FormSCN](https://www.formscn.space/)             | Read             |
| [Icon font generator](https://fontglyph.com/)     | Read             |
| [Remocn Studio](https://remocn.dev/)              | Read             |
