# skills

[![CI](https://github.com/pyyupsk/skills/actions/workflows/ci.yml/badge.svg)](https://github.com/pyyupsk/skills/actions/workflows/ci.yml)
[![Agent Skills](https://img.shields.io/badge/Agent_Skills-spec-d97757)](https://agentskills.io/specification)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-%3E%3D24.3-5fa04e?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Agent skills for design, motion, video, shipping code and usability testing. They work in Claude Code, Codex, Cursor, Gemini CLI, OpenCode and other agents that read the Agent Skills format.

[📘 Agent Skills spec](https://agentskills.io/specification) · [🌐 Website](https://fasu.dev)

## Features

- 🧩 18 skills, each a folder with a `SKILL.md` and the scripts it runs. Install one or all of them
- 🎨 Contrast checks that measure text over photos, video frames and shaders, not only flat colours
- 🌫️ A dark grainy gradient shader with a palette picker and a CSS fallback
- 🎞️ Motion curves, springs and a Remotion pipeline that asks you which easing to use before it builds anything
- 📼 A site recorder that scrolls a live page frame by frame on virtual time, so the video never stutters
- 🚢 Small working commits, safe npm releases and a public AI demo that nobody can drain
- 🔍 A check for third-party skills that reads every file before anything runs, then installs the exact commit it read
- 🧪 Scripts run on Node or uv with no build step, and are tested in CI

## Skills

### Design

| Skill                                               | What it does                                                                                        | Needs                                            |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| [`brand-identity`](skills/brand-identity)           | Makes a logo from what the brand means, then tests it beside its competitors and at 16 px           | Node, rsvg-convert                               |
| [`contrast-in-context`](skills/contrast-in-context) | Measures WCAG contrast on every surface a colour sits on, and text over images                      | Node, ffmpeg for images                          |
| [`design-director`](skills/design-director)         | Turns a web design brief into a working interface with desktop and mobile review                    | Node, Playwright and Chromium for browser checks |
| [`design-references`](skills/design-references)     | Finds live UI references on 21st.dev before you choose a design direction                           | Chrome DevTools MCP                              |
| [`grainy-backgrounds`](skills/grainy-backgrounds)   | Soft grainy WebGL gradients and PNG backgrounds with iridescent waves, edge glows, or light streaks | WebGL, Node and ffmpeg                           |
| [`tailwind-rules`](skills/tailwind-rules)           | Tailwind v4 classes the design-system way: tokens, variants, no raw colours or arbitrary values     | Nothing                                          |

### Motion and video

| Skill                                       | What it does                                                                                                                      | Needs                                     |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| [`game-montage`](skills/game-montage)       | Cuts game clips to the beat of a song: kills on real hits, slow motion, color grade, lyrics on walls, song edits, character edits | uv, ffmpeg, a Vulkan GPU for the AI steps |
| [`motion-curves`](skills/motion-curves)     | Picks the easing or spring with you, then gives it as CSS, GSAP, Remotion or Motion                                               | Nothing                                   |
| [`motion-graphics`](skills/motion-graphics) | Plans and builds videos in Remotion: brief, motion system, storyboard, build, QA                                                  | Remotion, Node                            |
| [`site-recorder`](skills/site-recorder)     | Records a website into mp4, webm or gif with a smooth scroll of your choice                                                       | Node, Playwright, ffmpeg                  |

### Shipping code

| Skill                                                     | What it does                                                                                    | Needs               |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------- |
| [`vertical-commits`](skills/vertical-commits)             | Plans work as a table of small commits, each one a working slice a user can try                 | Git                 |
| [`npm-release`](skills/npm-release)                       | Releases an npm package from GitHub Actions with trusted publishing, provenance and a changelog | npm 11.5.1+, GitHub |
| [`llm-endpoint-hardening`](skills/llm-endpoint-hardening) | Keeps a public AI demo from leaking its key or running up the bill                              | Nothing             |
| [`debugging`](skills/debugging)                           | Root-cause debugging: reproduce, trace, disprove each guess, then fix once                      | Nothing             |
| [`skill-vetting`](skills/skill-vetting)                   | Checks an agent skill before you install or update it, without running anything in it           | Node, git           |
| [`free-tier-fit`](skills/free-tier-fit)                   | Finds which free plan limit breaks first, at how many users, and what the stack then costs      | Node, web access    |

### Research

| Skill                                     | What it does                                                                                      | Needs                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------ |
| [`usability-test`](skills/usability-test) | Plans a test with real users and scores success, time, SEQ and SUS with intervals                 | Node                     |
| [`read-link`](skills/read-link)           | Reads a public video, post, image set or article without a login, and says what it could not read | Node, uv, ffmpeg, Chrome |

Node means Node.js 24.3 or later, which runs the `.ts` scripts directly. Bun works too.

## Quick start

With the [skills CLI](https://skills.sh):

```sh
npx skills add pyyupsk/skills                         # pick skills and agents from a list
npx skills add pyyupsk/skills --skill site-recorder   # one skill
```

As a Claude Code plugin:

```sh
claude plugin marketplace add pyyupsk/skills
claude plugin install pyyupsk@pyyupsk
```

### Start with Design Director

Install only this skill with `npx skills add pyyupsk/skills --skill design-director`. If you have a local copy, point your agent to [its instructions](skills/design-director/SKILL.md). Ask it to improve a specific page and name the action people should be able to complete. For example, “Improve the signup page on desktop and mobile. Keep the signup flow working and show me matching before-and-after views.”

Use an agent that can load the skill and open the running page. The design guidance and static exercises work with browser tools already available in the agent.

For a substantial design or review, install the companions that match the brief. Design Director asks the agent to load relevant companions when it can find them. Install them for the same agent as `design-director`, and use [the companion table](skills/design-director/SKILL.md#use-companion-skills-when-available) to choose. For example, use [Impeccable](https://github.com/pbakaus/impeccable) to critique an existing interface, [Taste Skill](https://github.com/Leonxlnx/taste-skill) for an open landing-page direction, and `contrast-in-context` from this repository to measure contrast. The companion table lists the upstream repository, declared skill name, and install command for each option.

```sh
npx skills add pyyupsk/skills --skill contrast-in-context
```

| Task                                           | Tooling                                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Review a page and exercise its main action     | Browser access at desktop and mobile widths. Use the host's browser for signed-in pages and external actions. |
| Run `check.ts` or record WebM with `record.ts` | Node 24.3+, Playwright, and its Chromium build.                                                               |
| Pair PNG captures with `compare.ts`            | Node 24.3+. Open the generated report in any modern browser.                                                  |
| Inspect or convert media                       | Use the project's media tools. FFprobe inspects an export, and FFmpeg can extract frames or convert formats.  |

The links in the reference library are reading material. Use libraries such as GSAP or Remotion when the job calls for them. For a review grounded in the product, bring real content, a page the agent can open, and a task with an observable result.

The skill includes a fictional landing page you can use to try the workflow. For the bundled browser check, use Node 24.3 or later, Playwright and Chromium. If your project has no Playwright setup, run `npm install --no-save --package-lock=false playwright` and `npx playwright install chromium` in a scratch directory. Run the example from that directory so the script can resolve Playwright. Set `skill_dir` to the absolute path of the installed `design-director` directory.

```sh
node "$skill_dir/scripts/check.ts" "$skill_dir/assets/landing.html" ./baseline 'Start a draft' '[data-draft]'
```

The check captures desktop and mobile baseline images and confirms that **Start a draft** opens the draft in both views. After editing a copy of the fixture, repeat the check for the revised HTML with `./revised` as the output directory. Pair the captures with `node "$skill_dir/scripts/compare.ts" ./baseline ./revised ./comparison.html`.

## Usage

You do not call a skill by hand. Each `SKILL.md` says when it applies. If your request matches, the agent loads the skill. Ask for the work:

```text
Record https://example.com as a 6 second loop for a portfolio post
Is the grey text on the hero image readable?
Make a launch video for this README
```

To update or remove skills:

```sh
npx skills update
npx skills remove site-recorder
claude plugin update pyyupsk@pyyupsk
```

## Development

You need Bun and Node 24.3 or later.

```sh
bun install
bun run lint
bun run format:check
bun run typecheck
bun run test
```

CI also checks each skill against the Agent Skills spec with `skills-ref`, and the plugin with `claude plugin validate --strict`.

## Why?

I wrote these while making real things: profile covers, portfolio videos, a design system. Each one began as a script I ran by hand. So each has a test or a check behind it, and a reason for every default. They are written to work for anyone, with no paths or tools that only my machine has.

## License

[MIT](LICENSE) © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)
