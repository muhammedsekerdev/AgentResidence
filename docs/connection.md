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

## How the game uses it

`game/app/Agents.cs` starts the programs, `game/app/Desk.cs` is the small server, and `game/web/src/agents.js` decides who hears what.

- One person is one process and one session. The game keeps only the session number, in `team.json`.
- The processes run with `--permission-mode manual`. Rules that you wrote in your own Claude Code settings still count, so things that you allowed there come without a question.
- Every agent has its own random key. The key goes through the environment of that process, not through the command line. A request with an `Origin` header (a web page) is refused.
- The page can answer only "yes", "no", or the answers to a question. It cannot change what the agent asked for.
- The coordinator has one more tool, `give_task`. It starts a turn of a worker, and that worker asks you like everybody else.
- At most five agents run at the same time, the others wait. A process without work closes after five minutes, and the session goes on with `--resume`.
- All processes are in one Windows job, so they end with the game, also after a crash.
- An answer can take hours. The server sends a sign of life every 15 seconds, and the time limits for silent tools are switched off for these processes.

Tested with a pretend program (`game/test/pretend.cs`, costs nothing): the whole way of an order, yes, no with a reason, questions, stop, go on, an error, and seven agents at once. Tested with the real one and a small model: an order, a task, a change after a yes, a command after a no, the end, and an answer after six minutes.

## Costs

Every `result` message has `total_cost_usd`. It counts from the start of the talk and goes on after `--resume`, so the game adds only the difference. These dollars use list prices. With a Claude plan they are a measure, not a bill. A `rate_limit_event` message says how full the 5 hour and the weekly limit of the plan are. This event is not described in the docs, so it can change. We read no other file for this.

The costs are saved in `team.json` on this computer, for 60 days.

## Limits

- Not tested: an answer after some hours, and a computer that sleeps while an agent waits.

- `claude agents --json` says `busy` for a worker of ours that waits for permission. So this list is not enough to know that somebody waits. We know it for our own workers, because the request comes to us.
- For sessions from other places we need hooks to know this. The docs say that hooks run in the desktop app too. We did not test it yet.
- There is no documented way to write to a session that is open in the desktop app. Two programs that write to one session can lose messages. So we only show these sessions.
- We do not read the files under `~/.claude/projects`. Their format can change.
- `claude -p` runs the hooks of a project without a trust question. So the game asks before the first start in a folder, and shows which settings files it found.

## Rules we follow

- No login screen, no reading or saving of keys. The person signs in with Claude Code itself.
- We do not change the `claude` program.
- No option that turns off permission checks. The app never says yes for the person.

## Not clear yet

The [legal page](https://code.claude.com/docs/en/legal-and-compliance) says that developers of products should use API keys, and that they may not send requests through the plan of their users. The same page says that a person can sign in to the unmodified Claude Code with their own plan. It does not say clearly if a free helper app like this one can be used with a plan. Only Anthropic can answer this.
