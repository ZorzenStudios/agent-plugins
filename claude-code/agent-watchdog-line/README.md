# Agent Watchdog line (Claude Code plugin)

Shows Agent Watchdog's **Prompt line** next to Claude Code's prompt: who needs you, what Watchdog found,
the blast radius (Pro), or all clear and today's cost (Pro). One line, picked by priority. When there's
nothing to say, it's not there.

**Needs [Agent Watchdog for VS Code](https://marketplace.visualstudio.com/items?itemName=zorzenstudios.agent-watchdog) 1.2.0 or later.** The extension
computes the line; this plugin only shows it.

## Where it shows

| Claude Code in | Where the line goes | Look |
|---|---|---|
| A terminal (including VS Code's terminal) | A row in the band directly above the prompt | `▲ watchdog Codex needs you in shop-web · 4 min` |
| The Desktop app | A row in the band directly above the prompt | The dog mark, then the shape and the line |
| The VS Code extension's chat panel | The plugin's status line, which the panel stacks directly above the prompt box | `▲ watchdog Codex needs you in shop-web · 4 min` |

Shapes and colours: ▲ needs you and ◆ found something (amber), ◎ checking or blast radius, ✓ all clear
(green). Every colour comes with a shape and a word.

Why two looks: Claude Code draws the band above the prompt only in the terminal and the Desktop app.
In the VS Code panel, a plugin can draw a pane (a framed region, which docks beside the chat when the panel
is wide) or a status line, which goes right above the prompt box. The status line is the one-line fit.

There's no click to open Mission control yet: that would need the VS Code extension to register a
`vscode://` URI handler, and it doesn't.

## How it works

- Every 5 seconds it reads `~/.agent-watchdog/promptline`, the file Agent Watchdog writes for its
  terminal status line. The file is the expiry, the agents, and one finished line.
- If the file is missing, can't be read, is more than 3 minutes old (VS Code closed or asleep), or holds
  anything unexpected, nothing shows.
- Terminal escapes (colours, links, cursor moves), control characters and bidi overrides are stripped.
  The line is cut at 200 characters.
- **Read-only, no network.** It reads one file and the `HOME` variable. It writes nothing and starts no
  process. `claude plugin validate .` lists exactly what it calls.

**When the file exists:** Agent Watchdog writes it once a Claude Code (or Copilot CLI) status line is
connected. In VS Code, run **Connect Claude Code** in Agent Watchdog and allow the status line.

**In a terminal you'll see the line twice:** once in the band and once in Watchdog's status line under
the prompt. To keep only the band, turn off **Claude Code status line**
(`zorzen.watchdog.promptLine.claudeStatusLine`) in Agent Watchdog's settings. The file keeps being written.

macOS and Linux only, like the status line.

## Install

Needs Claude Code 2.1.290 or later in the terminal and the Desktop app (`claude --version`), and the
Claude Code VS Code extension 2.1.299 or later for the chat panel (2.1.304 on Bedrock and other setups
without feature flags).

```sh
claude plugin marketplace add ZorzenStudios/agent-plugins
claude plugin install agent-watchdog-line@zorzen
```

## Uninstall

```sh
claude plugin uninstall agent-watchdog-line@zorzen
claude plugin marketplace remove zorzen
```

## Licence

Proprietary, free to use. See [LICENSE.md](LICENSE.md).
