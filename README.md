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

Each app copies the files from `templates/callers/` unchanged. They call the reusable workflows with `uses: stasura-studio/platform/.github/workflows/<file>@main` and read two repository variables of the app.

## Names to set (values never go in this repo)

Variables in `platform`: `BASE_DOMAIN`, `DEPLOY_RUNNER` (runner labels as a JSON array). `new-app` copies them into each new app repo.

Secrets in `platform`:
- `PLATFORM_ADMIN_TOKEN`: create repos and set variables (used by `new-app`)
- `PLATFORM_READ_TOKEN`: read access to the organization's repos (used by `drift-check`)
- `CLAUDE_CODE_OAUTH_TOKEN` and `CLAUDE_GH_TOKEN`: only needed here if `new-app` has to copy them into each app repo

Secrets in every app repo (or at organization level, if that reaches private repos): `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_GH_TOKEN`.

## Rules for this repo

- Public repos never run jobs on the home server. The runner arrives as an input from the private app repo.
- English only.
- `validate.yml` fails the PR if it finds a token, address, domain or home-server runner label.
