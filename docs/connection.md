# How the app talks to Claude Code

Checked on 2026-12-31 with Claude Code 2.1.358 on Windows 11. Test: [`spikes/connection`](../spikes/connection/connection.cs).

## What we tested

One worker is one long `claude -p` process with `stream-json` input and output. The app starts the `claude` program that is already on the computer.

| Check | Result |
|---|---|
| Send many messages to the same worker | Works |
| A permission request comes to our app, the answer "yes" works | Works |
| The answer "no" stops the command | Works |
| A question from the worker comes to our app, the answer goes back | Works |
| Close the worker, start it again with `--resume`, it remembers | Works |
| See sessions from other places with `claude agents --json --all` | Works, a session from the Claude desktop app is in the list too |

Requests come through `--permission-prompt-tool`. This is a small MCP server inside our app. It listens only on `127.0.0.1`, on a random port, with a random key.

## Limits

- `claude agents --json` says `busy` for a worker of ours that waits for permission. So this list is not enough to know that somebody waits. We know it for our own workers, because the request comes to us.
- For sessions from other places we need hooks to know this. The docs say that hooks run in the desktop app too. We did not test it yet.
- There is no documented way to write to a session that is open in the desktop app. Two programs that write to one session can lose messages. So we only show these sessions.
- We do not read the files under `~/.claude/projects`. Their format can change.
- `claude -p` runs the hooks of a project without a trust question. The app must ask the person before it opens a new project.

## Rules we follow

- No login screen, no reading or saving of keys. The person signs in with Claude Code itself.
- We do not change the `claude` program.
- No option that turns off permission checks. The app never says yes for the person.

## Not clear yet

The [legal page](https://code.claude.com/docs/en/legal-and-compliance) says that developers of products should use API keys, and that they may not send requests through the plan of their users. The same page says that a person can sign in to the unmodified Claude Code with their own plan. It does not say clearly if a free helper app like this one can be used with a plan. Only Anthropic can answer this.
