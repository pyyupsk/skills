---
name: npm-release
description: Set up and run a safe npm release from GitHub Actions. Covers trusted publishing (OIDC, no npm token), provenance, version bumps, a changelog and GitHub releases, for one package or a workspace. Use it to publish to npm, release or ship a version, set up trusted publishing, add provenance or remove NPM_TOKEN. Also use it to pick Changesets, bumpp, release-please or semantic-release, to fix a failed npm publish, or when the user says "release", "ออก version", "ปล่อย version", "publish npm".
license: MIT
compatibility: Needs a GitHub repo with GitHub-hosted runners, npm CLI 11.5.1 or later and Node.js 22.14.0 or later in CI. The templates install the latest npm, which needs Node.js 22.22.2, 24.15.0, 26 or later. The `npm trust` command needs npm 11.15.0 or later on your machine.
---

# npm release

A safe release has three parts. CI publishes from a known commit. Nobody holds a long-lived npm token. The tarball on npm is the one you tested. Trusted publishing gives you the first two. The checklist gives you the third.

## 1. Pick the flow

| Repo                                                  | Version tool | Trigger                                  | Template                                                     |
| ----------------------------------------------------- | ------------ | ---------------------------------------- | ------------------------------------------------------------ |
| One package                                           | bumpp        | push of a `v*` tag                       | [assets/release-single.yml](assets/release-single.yml)       |
| Workspace, 2 or more packages with their own versions | Changesets   | push to `main` (merge of the version PR) | [assets/release-workspace.yml](assets/release-workspace.yml) |

Other tools, one line each:

- bumpp: you pick the version by hand, it commits, tags and pushes. Best for one package and one maintainer.
- Changesets: each PR adds a small file that says which packages change and how. Best for workspaces and for PRs from other people.
- release-please: reads Conventional Commits and keeps a release PR open. For a release PR without changeset files, use it.
- semantic-release: reads Conventional Commits and publishes on every push to `main` with no human step. If every merge is a release, use it.

GitHub release notes for each flow:

- bumpp flow: `changelogithub` writes the release from Conventional Commits since the last tag.
- Changesets flow: `changesets/action` creates one release per package from its `CHANGELOG.md`.
- No tool: `gh release create v1.2.3 --generate-notes` lists the merged PRs. Group them by label in `.github/release.yml`.

## 2. Set up the package

1. Check the name and the manifest.

   ```sh
   npm view <name>                # 404 means the name is free
   npm pkg fix                    # normalises repository, bin and other fields
   ```

2. Set these fields in `package.json`. `repository.url` must match the GitHub repo exactly, or the publish fails.

   ```json
   {
     "repository": { "type": "git", "url": "git+https://github.com/<owner>/<repo>.git" },
     "files": ["dist"],
     "bin": { "my-cli": "dist/cli.js" },
     "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
     "publishConfig": { "access": "public" }
   }
   ```

   Write `bin` paths without `./`. `exports` paths keep `./`. A scoped package needs `"access": "public"` or the first publish fails with 402.

3. Publish the first version by hand from your machine. A trusted publisher can only be added to a package that already exists on npm.

   ```sh
   npm login
   npm publish --access public    # asks for 2FA
   ```

## 3. Connect npm to GitHub (trusted publishing)

Trusted publishing swaps a GitHub OIDC token for a short-lived npm token during the job. There is no secret to store or leak.

Option A, the CLI (npm 11.15.0 or later, account 2FA on):

```sh
npm trust github <name> --repo <owner>/<repo> --file release.yml --allow-publish
npm trust list <name>
```

If the job uses a GitHub environment, add `--env npm`. Then add that environment in the repo settings with required reviewers, so a person approves each publish.

Option B, the website: npmjs.com, package page, Settings, Trusted Publisher, GitHub Actions. Fill in the owner, the repo, the workflow file name and the environment (optional).

Each of these rules breaks the publish if it is wrong.

- `--file` is the file name only, with `.yml`, case-sensitive. For `workflow_call`, it is the name of the calling workflow.
- The publish job has `permissions: id-token: write`.
- The runner is GitHub-hosted. Self-hosted runners do not work.
- npm does not check the trusted publisher on save. Errors show at publish time.
- If no publish succeeds within 2 days, a new trusted publisher expires. Delete it and add it again.
- A trusted publisher cannot be edited. Revoke it (`npm trust revoke <name> --id <id>`) and create a new one.
- Every package in a workspace needs its own trusted publisher.

After the first CI publish works, close the token door. On npmjs.com, package Settings, Publishing access, select "Require two-factor authentication and disallow tokens". Trusted publishing keeps working. Then delete old automation tokens and the `NPM_TOKEN` secret.

## 4. Add the workflow

Copy the template for your flow into `.github/workflows/release.yml`. Then pin the actions:

```sh
gh extension install wayneashleyberry/gh-act   # once
gh act update --pin
```

Commit the workflow and the pins together. If the repo already has `NPM_TOKEN` in `setup-node` or `NODE_AUTH_TOKEN` env, remove it. A token in `.npmrc` takes priority in some npm and pnpm versions.

Provenance comes for free. With trusted publishing, npm adds a provenance statement on its own, without `--provenance`. The repo and the package must both be public. A private repo publishes without provenance.

### Only the publish job gets the OIDC token

Both templates build and test in one job and publish in another. Only the publish job has `id-token: write`. Keep it that way. In May 2026, a poisoned Actions cache ran code inside a release job, took its OIDC token and published 84 bad versions of TanStack packages, with no npm token stolen. Keep caches off in the release workflow, and run no project code in the publish job.

### Package managers

npm runs the publish in both templates on purpose. Use the other tool for install, build and test only.

| Tool | Install in CI                    | Publish                                                                                                                                                                       |
| ---- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm  | `npm ci`                         | `npm publish`                                                                                                                                                                 |
| bun  | `bun install --frozen-lockfile`  | `bun publish` has no OIDC support. Run `npm publish`. If deps use `workspace:` or `catalog:`, run `bun pm pack` first, then `npm publish ./<file>.tgz`.                       |
| pnpm | `pnpm install --frozen-lockfile` | `pnpm publish` replaces `workspace:` ranges. pnpm 11 before 11.1.3 fails OIDC with the `.npmrc` that `setup-node` writes. There, `pnpm pack` then `npm publish ./<file>.tgz`. |

Add `oven-sh/setup-bun` or `pnpm/action-setup` before `setup-node` when you use them. Keep the `npm install --global npm@latest` step in the publish job, because `setup-node` ships the npm that came with that Node version. If you use npm 12 in a build job too, it blocks install scripts of dependencies unless `allowScripts` permits them, so a native module can stay unbuilt.

## 5. Cut a release

One package:

```sh
npx bumpp --execute "npm install"   # pick the version, commit, tag vX.Y.Z, push
```

Put it in `package.json` as `"release": "bumpp --execute \"npm install\""`. With bun, use `bun install` there and commit `bun.lock`. A version change in a workspace changes the lockfile, and `--frozen-lockfile` fails in CI without it. Use `bumpp --no-push` to look at the commit before it leaves your machine.

Workspace. The template needs Changesets CLI v3. For a repo on v2, use `changesets/action@v1` and its own inputs.

```sh
npx changeset init
npx changeset            # in each PR: pick packages and patch, minor or major
```

Add `"version-packages": "changeset version && npm install --package-lock-only"` to the root `package.json` (`bun install` or `pnpm install` for those tools). Set `"access": "public"` in `.changeset/config.json` for scoped packages. Turn on "Allow GitHub Actions to create and approve pull requests" in the repo settings, Actions, General. Merge the "Version Packages" PR to publish.

`changeset publish` skips versions that are already on npm, so a rerun after a half-done publish is safe. It publishes in dependency order.

If the user wants a manual gate instead of a release on every merge, use `on: workflow_dispatch`, and fail the job unless `$GITHUB_REF` is `refs/heads/main`. Keep the same filename in the trusted publisher.

## 6. Protect the tags

Anyone who can push a `v*` tag can publish in the bumpp flow. Add a tag ruleset: repo Settings, Rules, Rulesets, New tag ruleset.

- Target: include pattern `v*` (and `*@*` for Changesets tags).
- Rules: Restrict creations, Restrict updates, Restrict deletions, Block force pushes.
- Bypass list: maintainers only.

For a second gate, set a GitHub environment with required reviewers on the publish job and name it in the trusted publisher.

### Approve each version on npm (strongest gate)

With staged publishing, CI can only hand a version to npm. A maintainer releases it with 2FA, so a hijacked workflow cannot publish. It needs npm 11.15.0 or later. Changesets does not support it yet, so this is for the single-package flow.

1. Create the trusted publisher with `--allow-stage-publish` in place of `--allow-publish`.
2. In the publish job, replace `npm publish` with `npm stage publish`.
3. After the workflow ran, look at the version and approve it.

   ```sh
   npm stage list <name>
   npm stage download <stage-id>   # inspect the tarball
   npm stage approve <stage-id>    # asks for 2FA
   ```

The GitHub release from the workflow then appears before the version is live on npm.

## Pre-publish checklist

Run these locally before the first release and in CI before each publish.

```sh
npm pack --dry-run                          # list the files in the tarball
npx publint                                 # package.json fields, exports, files
npx @arethetypeswrong/cli --pack .          # types resolve for every entry point
npm publish --dry-run                       # shows auto-corrected fields
```

- [ ] The tarball holds `dist/`, `README`, `LICENSE` and nothing else. No `.env`, tests or source maps you did not plan.
- [ ] `npm publish --dry-run` prints no "auto-corrected some errors" warning. Fix each one with `npm pkg fix`.
- [ ] Each `bin` file starts with `#!/usr/bin/env node` and its path has no `./`.
- [ ] Each path in `exports` and `types` exists after the build.
- [ ] The tag version equals `package.json` version (the single template checks it).
- [ ] The lockfile changed with the version and is committed.
- [ ] `repository.url` matches the repo. `npm trust list <name>` shows the right file.
- [ ] For an ESM-only package, run attw with `--profile esm-only`.

## When it fails

| Error or symptom                                                 | Cause and fix                                                                                                                                                                                                                     |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ENEEDAUTH` or `E404 Not Found - PUT`                            | No OIDC exchange. Check `id-token: write`, npm 11.5.1 or later (`npm -v` in the log), the workflow filename, owner, repo and environment in the trusted publisher.                                                                |
| `E422` about provenance or the repository                        | `repository.url` does not match the repo that ran the job. Fix it and publish a new version.                                                                                                                                      |
| Works once, then `E404` after you renamed the workflow           | The trusted publisher names the old file. Revoke it and add a new one.                                                                                                                                                            |
| `E403 You cannot publish over the previously published versions` | That version is on npm. Bump the version. A version number can never be reused, not even after unpublish.                                                                                                                         |
| `E402 Payment Required`                                          | Scoped package without `"access": "public"`.                                                                                                                                                                                      |
| `bin[...] script name ... was invalid and removed`               | Often only the leading `./`: npm normalizes the path and keeps the entry, although the text says removed. Run `npm pkg fix`, then check with `npm pack --dry-run` that the file is in the tarball.                                |
| Publish works, no provenance badge                               | Repo or package is private, or a token was used instead of OIDC.                                                                                                                                                                  |
| `bun publish` or `pnpm publish` fails with auth errors           | bun has no OIDC support, and pnpm 11 before 11.1.3 has a bug. Pack with that tool, publish the tarball with `npm publish`.                                                                                                        |
| `workspace:*` or `catalog:` in the published `package.json`      | `npm publish` ran on the folder. Pack with bun or pnpm first.                                                                                                                                                                     |
| CI fails on `--frozen-lockfile` after a release commit           | The version bump did not update the lockfile. Run install, commit the lockfile.                                                                                                                                                   |
| Tag pushed, no workflow run                                      | The tag was pushed with `GITHUB_TOKEN` from another workflow (it does not trigger workflows), or the tag pattern does not match.                                                                                                  |
| changelogithub release is empty                                  | Checkout without `fetch-depth: 0`, or commits are not Conventional Commits.                                                                                                                                                       |
| Half the packages published                                      | Fix the cause and rerun. `changeset publish` skips versions already on npm.                                                                                                                                                       |
| Bad version published                                            | Publish a fixed patch. Use `npm deprecate <name>@<version> "<reason>"` for the bad one. You can unpublish within 72 hours if nothing depends on it. Later, it also needs under 300 downloads in the last week and a single owner. |

`npm deprecate` needs a normal login. OIDC covers `npm publish` and `npm stage publish`. It also covers `npm dist-tag` with npm 11.21.0 or later (12.2.0 on npm 12), if you turn on "Allow npm dist-tag" for the trusted publisher on npmjs.com.

## Sources

- npm trusted publishing: <https://docs.npmjs.com/trusted-publishers>
- `npm trust`: <https://docs.npmjs.com/cli/v12/commands/npm-trust>
- Staged publishing: <https://docs.npmjs.com/staged-publishing>
- TanStack attack, May 2026: <https://tanstack.com/blog/npm-supply-chain-compromise-postmortem>
- Changesets, separate jobs: <https://changesets.dev/guide/automating>
- Provenance: <https://docs.npmjs.com/generating-provenance-statements>
- `package.json` fields (`files`, `bin`, `exports`): <https://docs.npmjs.com/cli/v12/configuring-npm/package-json>
- Unpublish policy: <https://docs.npmjs.com/policies/unpublish>
- bin warning wording: <https://github.com/npm/cli/pull/10384>
- Changesets action: <https://github.com/changesets/action>
- bumpp: <https://github.com/antfu-collective/bumpp>
- changelogithub: <https://github.com/antfu/changelogithub>
- release-please: <https://github.com/googleapis/release-please>
- semantic-release: <https://github.com/semantic-release/semantic-release>
- GitHub release notes: <https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes>
- Rulesets: <https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets>
- publint: <https://publint.dev>
- Are the Types Wrong: <https://github.com/arethetypeswrong/arethetypeswrong.github.io>
- bun publish OIDC issue: <https://github.com/oven-sh/bun/issues/22423>
- pnpm OIDC fix: <https://github.com/pnpm/pnpm/issues/11513>
