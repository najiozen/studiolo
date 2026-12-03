<p align="center">
  <img src="assets/logo.png" width="128" height="128" alt="Studiolo logo">
</p>

<h1 align="center">Studiolo</h1>

<p align="center">A desktop app that runs a small software team of AI agents on Claude Code, shown at work in an isometric office.</p>

<!-- TODO: add a screenshot of the office view (assets/screenshot.png) once the UI is final. -->

> The UI is currently Turkish; English localization is on the roadmap.

## What it is

Studiolo is a Tauri 2 desktop application. It turns an idea into a requirements document (SRS), a plan, code, a quality review and a release, using a team of eight agents that each run as a separate session of your local [Claude Code](https://docs.claude.com/en/docs/claude-code) CLI.

The team sits at desks in an isometric office. You can watch them move around, click on any employee to open their notebook and conversation, and talk to them directly.

Studiolo does not call any model API itself. All model work goes through the `claude` command already installed and signed in on your machine.

## How it works

The team has three groups under a general manager. Each lead hands work to their specialists.

| Role (UI name)                              | Group        | Writes code |
| ------------------------------------------- | ------------ | ----------- |
| General manager (Genel Müdür)               | Management   | No          |
| Product lead (Ürün Lideri)                  | Product      | No          |
| Experience designer (Deneyim Tasarımcısı)   | Product      | Yes         |
| Development lead (Geliştirme Lideri)        | Development  | No          |
| Client developer (İstemci Geliştirici)      | Development  | Yes         |
| Server developer (Sunucu Geliştirici)       | Development  | Yes         |
| Quality lead (Kalite Lideri)                | Quality      | No          |
| Test specialist (Test Uzmanı)               | Quality      | Yes         |

```mermaid
flowchart LR
    U[You] -->|idea| GM[General manager]
    GM -->|SRS draft| U
    U -->|approve SRS| GM
    GM --> PL[Product lead]
    GM --> DL[Development lead]
    GM --> QL[Quality lead]
    PL --> D[Designer]
    DL --> C[Client developer]
    DL --> S[Server developer]
    QL --> T[Test specialist]
    D & C & S & T -->|code| R[(Project folder)]
    QL & T -->|review notes| R
    S -->|deploy| SRV[(Server over SSH)]
```

1. You describe an idea to the general manager. The conversation produces an SRS draft.
2. You approve the SRS. Nothing is planned or written before approval.
3. The general manager distributes the work to the three leads; each lead splits it between their specialists.
4. Specialists write code in the selected project folder. Each run is limited to the tools that step needs (for example, read and edit only, or a fixed set of build commands).
5. The quality lead and test specialist read the project and write review notes.
6. Once both review notes exist, the server developer can deploy the project.

Each employee keeps a Markdown notebook with fixed sections (current task, decisions, changed files, unfinished work, next step, expected). The notebook is passed back into their next session, so work continues across runs.

## Features

- Isometric office rendered with Phaser 3, with pathfinding and animated characters.
- Per-employee notebook and conversation history, viewable from the UI.
- Chat and plan modes, with structured questions and plan approval cards.
- Image attachments in chat.
- Multiple workspaces: local folders, SSH targets and the app's own folder.
- Built-in code editor (CodeMirror 6) with a file tree for local projects.
- Live preview window that runs the project's web dev server when one is found.
- Model selection for the team (Sonnet, Opus, Fable, Haiku).
- Per-step permission profiles passed to the Claude Code CLI.

## Requirements

- [Claude Code](https://docs.claude.com/en/docs/claude-code) CLI installed, on `PATH` (or in `~/.local/bin`), and signed in.
- Node.js 20 or newer. Running the pathfinding tests needs Node.js 22.6 or newer.
- Rust (stable) and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform.
- `ssh` on `PATH` for SSH workspaces and deploys.

Supported platforms: macOS and Windows. Linux builds through Tauri but has not been tested.

## Install / Build from source

```sh
git clone https://github.com/najiozen/studiolo.git
cd studiolo
npm install
npm run tauri dev
```

Release build:

```sh
npm run tauri build
```

Installers are written to `src-tauri/target/release/bundle/`.

Tests:

```sh
cd src-tauri && cargo test     # Rust
npm run yol                    # pathfinding (Node.js 22.6+)
npm run build                  # type check and frontend build
```

## Project data

Studiolo keeps its state in a data folder, chosen in this order:

1. The `STUDIOLO_HOME` environment variable, if set.
2. In development builds (`npm run tauri dev`), the `sirket/` folder of the source checkout.
3. Otherwise, the app data folder for `dev.studiolo.app`:
   - macOS: `~/Library/Application Support/dev.studiolo.app`
   - Windows: `%APPDATA%\dev.studiolo.app`
   - Linux: `~/.local/share/dev.studiolo.app`

On first launch Studiolo writes the default team roster into an empty data folder. It never overwrites a file that already exists, so you can edit the roster in place.

| Path              | Contents                                                       |
| ----------------- | -------------------------------------------------------------- |
| `kadrolar.json`   | Team roster: names, roles, groups, desk positions, appearance |
| `srs.md`          | Current SRS text                                               |
| `srs.json`        | SRS status (`taslak` draft or `onayli` approved)               |
| `model.json`      | Selected model; defaults to Sonnet when missing                |
| `proje.json`      | Workspace list and the selected workspace                      |
| `sunucu.json`     | Deploy target address and tunnel                               |
| `calisanlar/`     | Each employee's notebook and conversation                      |
| `sohbetler/`      | Per-workspace chat sessions                                    |

In the repository only `sirket/kadrolar.json` is tracked; it is also the default roster bundled into the app. Everything else is created at runtime and ignored by git.

The built-in "office" workspace is the source checkout in development builds and the data folder in release builds. A project folder you add cannot be inside that workspace.

When a code-writing step runs in a project folder that has no `.claude/settings.json`, Studiolo creates one that allows `Read`, `Edit` and `Write` and denies `Bash`, `PowerShell` and `WebFetch`. An existing settings file is left unchanged.

## Deploy over SSH

You can add an SSH workspace (user, host, port, remote folder). Studiolo tests the connection with `ssh -o BatchMode=yes` and accepts a new host key on first connect (`StrictHostKeyChecking=accept-new`). It uses your existing SSH keys and agent; it never asks for or stores passwords.

The deploy step is run by the server developer agent. It reads the deploy address and tunnel from `sunucu.json` in the data folder, the development lead's scope and the SRS, then performs the deploy itself. It starts only after both quality review notes exist.

Security notes:

- During a deploy the agent can run any shell command on your machine without asking, using your SSH credentials. File edits and web fetches are disabled for that step. Review the plan and the target before you start a deploy.
- Use a dedicated deploy user with limited rights on the server.
- Verify the host key fingerprint yourself before the first connection, since new keys are accepted automatically.

## Roadmap

- English UI, then other languages.
- Data folder picker in the UI (today: `STUDIOLO_HOME`).
- Screenshots.
- Tested Linux packages.

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
