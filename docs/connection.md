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

`game/app/Agents.cs` starts the programs, `game/app/Desk.cs` is the small server, `game/web/src/agents.js` decides who hears what, and `game/web/src/reports.js` brings finished work to you.

- One person is one process and one session. The game keeps only the session number, in `team.json`.
- An agent can also take over a talk that you already have in Claude Code. The game shows the titles of the talks of a project, and you choose a look for each one. It goes on with `--resume`, without a copy, so the agent remembers everything, and what you write in the game goes to the same talk.
- One team can have talks in more than one folder. The list shows the talks of the chosen folder first, then the talks of all folders inside it and of the folders above it. On the way up it stops at general places (a drive, your home folder, Documents, Desktop) and at a folder that only collects projects: no git repository itself, and two or more other projects in it. The real folder of a talk comes from its file.
- Every agent starts in the folder of its own talk. The game asks you once for each new folder, before anything starts there. An office saves the folders that you said yes to.
- The processes run with `--permission-mode manual`. Rules that you wrote in your own Claude Code settings still count, so things that you allowed there come without a question.
- Every agent has its own random key. The key goes through the environment of that process, not through the command line. A request with an `Origin` header (a web page) is refused.
- The page can answer only "yes", "no", or the answers to a question. It cannot change what the agent asked for.
- The coordinator has one more tool, `give_task`. It starts a turn of a worker, and that worker asks you like everybody else.
- Finished work and errors go from the worker to the coordinator, then to the head coordinator, then to you. This is only walking and ready sentences, no agent runs for it. It also works while the head coordinator is busy. Permission requests and questions do not go this way: that agent comes to you directly.
- A report stays in `team.json` until you answered its card, so it is still there after the game was closed. The next message that you write to the head coordinator also contains the reports that are new for this agent, at most 20 and 300 letters each.
- At most five agents run at the same time, the others wait. A process without work closes after five minutes, and the session goes on with `--resume`.
- All processes are in one Windows job, so they end with the game, also after a crash.
- The coordinator can ask to change the rules of the office (`change_rules`). You see the change on a card first.
- If you describe an office in your own words, one short run of Claude without any tools makes the plan of the room. The game checks every number in this plan and builds the room itself.
- An answer can take hours. The server sends a sign of life every 15 seconds, and the time limits for silent tools are switched off for these processes.

Tested with a pretend program (`game/test/pretend.cs`, costs nothing): the whole way of an order, yes, no with a reason, questions, stop, go on, an error, seven agents at once, and the way of the reports to you. Tested with the real one and a small model: an order, a task, a change after a yes, a command after a no, the end, and an answer after six minutes.

## One talk, two places

The talks are files in `~/.claude/projects`. The game reads the title and the messages from there. This is not a documented format, so it can change. Then the game still works, but without titles and old messages. The game never writes to these files. Only `claude` does.

Two programs must not write to one talk at the same time:

- If the talk is in the middle of an answer in another window, your message from the game waits, and goes out when the talk is free.
- If the talk went on in another window, the game closes its own quiet process and starts it again with `--resume`. So the agent knows the new messages.
- A talk can be quiet and still be open in another window. Before each message the game asks `claude agents --json`. This list has every session with a running process. If another program has the talk open, the agent comes to you, and you choose: wait until it is closed there, or write anyway. The game never closes another program. After "write anyway" it does not ask again for the same window.
- If the list does not work, the agent says that the game could not look, once for each agent, and you decide.
- A Claude window that is already open may show the messages from the game only after you open the talk again.

Tested with the real program and a small model: an old talk with a secret word, a question from the game, a message from outside, and a second question from the game. It was one file the whole time, and the agent knew both. Not tested: how the Claude desktop app shows this. The question about other windows is tested only with the pretend program.

## Costs

Every `result` message has `total_cost_usd`. It counts from the start of the talk and goes on after `--resume`, so the game adds only the difference. For a talk from outside, the old costs are read from its file and not counted. These dollars use list prices. With a Claude plan they are a measure, not a bill. A `rate_limit_event` message says how full the 5 hour and the weekly limit of the plan are. This event is not described in the docs, so it can change. We read no other file for this.

The costs are saved in `team.json` on this computer, for 60 days.

## Limits

- Not tested: an answer after some hours, and a computer that sleeps while an agent waits.

- The list of open sessions gives a session number only "when set". A session without a number cannot be found. A session on another computer is not in the list. If somebody opens the talk in Claude after the message went out, the game does not see it before the next message.
- `claude agents --json` says `busy` for a worker of ours that waits for permission. So this list is not enough to know that somebody waits. We know it for our own workers, because the request comes to us.
- For sessions from other places we need hooks to know this. The docs say that hooks run in the desktop app too. We did not test it yet.
- `claude -p` runs the hooks of a project without a trust question. So the game asks before the first start in a folder, and shows which settings files it found.

## Rules we follow

- No login screen, no reading or saving of keys. The person signs in with Claude Code itself.
- We do not change the `claude` program.
- No option that turns off permission checks. The app never says yes for the person.

## Not clear yet

The [legal page](https://code.claude.com/docs/en/legal-and-compliance) says that developers of products should use API keys, and that they may not send requests through the plan of their users. The same page says that a person can sign in to the unmodified Claude Code with their own plan. It does not say clearly if a free helper app like this one can be used with a plan. Only Anthropic can answer this.
