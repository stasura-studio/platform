# platform

Shared workflows for every app in the stasura-studio organization. This repo is public: it never holds secrets, addresses or domain names.

## What is here

| File | What it does |
|---|---|
| `.github/workflows/ci-cd.yml` | Reusable: test, build, preview, screenshots, staging, production |
| `.github/workflows/claude.yml` | Reusable: `@claude` issues and comments start the AI developer |
| `.github/workflows/claude-review.yml` | Reusable: one short review comment per PR |
| `.github/workflows/follow-ups.yml` | Reusable: on merge, the reviewer's small notes go to one follow-up ticket |
| `.github/workflows/cleanup.yml` | Reusable: weekly cleanup of screenshots and images |
| `.github/workflows/guard-main.yml` | Opens an issue when a push to main is not a PR merge |
| `.github/workflows/drift-check.yml` | Weekly: reports app repos whose caller workflows differ from the templates |
| `.github/workflows/new-app.yml` | Creates a new app repo from `starter-app` |
| `.github/workflows/validate.yml` | Checks this repo on every PR (hosted runner) |
| `templates/callers/` | The exact caller files every app repo carries in `.github/workflows/` |

## How an app uses it

Each app copies the files from `templates/callers/` unchanged. They call the reusable workflows with `uses: stasura-studio/platform/.github/workflows/<file>@v1`. App-specific settings live in the app's repository variables, never in the caller files, so every app's callers stay identical and the weekly drift check can spot a hand edit.

## Versions

`@v1` is a label that always points at the newest tested 1.x of these workflows. Small fixes and new action versions reach every app once `v1` is moved. A change that could break an app becomes `v2`, and each app moves to it on purpose by editing its caller files. `@main` is never used by apps.

Dependabot proposes the action-version bumps in this repo each week as one grouped PR.

## Names to set (values never go in this repo)

Variables in `platform`: `BASE_DOMAIN`, `DEPLOY_RUNNER` (runner labels as a JSON array). `new-app` copies them into each new app repo.

Optional variables in an app repo: `LINT_COMMAND` (default: HTML lint when a `site/` folder exists), `PUBLIC_URL` (production's public address), `PRODUCTION_ENV` (extra production settings, one `KEY=value` per line). Optional secret: `PRODUCTION_SECRETS` (same format, production only).

Optional files in an app repo: `screenshot-map.txt` (which file draws which page) and `screenshot-pages.txt` (pages to photograph when shared code changes); a PR can also list its pages on one line, `Screens: /a, /b`. The screenshot script is `scripts/screenshots.js` here; an element marked `data-shot-mask` is greyed out so it never counts as a change.

Files to copy into an app: `templates/files/` (`dependabot.yml`, `pull_request_template.md`).

Secrets in `platform`:
- `PLATFORM_ADMIN_TOKEN`: create repos and set variables (used by `new-app`)
- `PLATFORM_READ_TOKEN`: read access to the organization's repos (used by `drift-check`)
- `CLAUDE_CODE_OAUTH_TOKEN` and `CLAUDE_GH_TOKEN`: only needed here if `new-app` has to copy them into each app repo

Secrets in every app repo (or at organization level, if that reaches private repos): `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_GH_TOKEN`.

## Rules for this repo

- Public repos never run jobs on the home server. The runner arrives as an input from the private app repo.
- English only.
- `validate.yml` fails the PR if it finds a token, address, domain or home-server runner label.
