# CybeDefend plugin

A full security audit of the repository you are working in, in one command,
before each deploy. Type `/cybedefend` in your coding agent. The open source
scanners that fit your stack run first (code, dependencies, secrets,
infrastructure as code, CI/CD, containers). Then the AI scanner, which is your
own coding agent following CybeDefend's method, reviews every entry point for
the flaws static scanners cannot see (business logic, rights between users,
flaws that only show when the code runs) and proves each one with an exploit
written as a test. The audit answers SHIP, SHIP with what to fix, or NOT YET,
with the fix for each finding.

Source, documentation and issues: https://github.com/CybeDefend/cybedefend

## The two skills

| Skill | What it does |
|---|---|
| `cybedefend` | The audit. The first run sets everything up by itself and asks nothing. |
| `cybedefend-setup` | Self-host the dashboard on a server, behind HTTPS, or with scans on a Kubernetes cluster. |

## Install

Claude Code:

```
/plugin marketplace add CybeDefend/cybedefend
/plugin install cybedefend@cybedefend
```

Any coding agent that reads skills (Cursor, GitHub Copilot, Codex, Gemini CLI,
OpenCode and others):

```
npx skills add CybeDefend/cybedefend -g
```

## What it runs, what it sends

Everything stays on your machine. Nothing is sent to CybeDefend: no account,
no API key, no telemetry, no other model. The AI part is the coding agent you
already use.

- **Docker.** The first run starts the open source CybeDefend dashboard with
  Docker Compose on this machine, in `~/.cybedefend/appsec`. It downloads the
  dashboard's container images (about 6 GB) from GitHub's container registry,
  and builds them from source when they cannot be downloaded.
- **Git.** It clones https://github.com/CybeDefend/cybedefend (the dashboard's
  files) and https://github.com/CybeDefend/cybedefend-scanners (the scanners'
  images and rules) into that folder, and pulls them on later runs.
- **Scanners.** The scanners (such as Opengrep, Trivy, Gitleaks and zizmor) run
  in containers on this machine, on your repository.
- **The dashboard.** Results go to that dashboard only, at `localhost`. The
  first run creates its admin user, a token kept in
  `~/.cybedefend/appsec`, a project for your repository and a default
  pre-deploy policy.
- **MCP.** When Claude Code is installed, the first run adds the dashboard's
  MCP server to its configuration in local scope (this repository on this
  machine), never in a file of the repository. Other agents get the address to
  add themselves.
- **Tests.** The exploit tests the AI scanner writes are files in your
  repository, for you to review, keep or delete.
- **Token counts.** The report can show how many tokens the run cost, read from
  your agent's own session log on this machine. Nothing leaves the machine.
  `CYBEDEFEND_NO_USAGE=1` turns it off.
- **The report page** loads its fonts from Google Fonts when you open it.

## License

AGPL-3.0-only, the license of the repository
(https://github.com/CybeDefend/cybedefend/blob/main/LICENSE). Parts of the
method are adapted from Cloudflare's security-audit skill under the MIT
License: see `cybedefend/NOTICE`.
