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
- The processes run with `--permission-mode manual`, or with `auto` if you choose that, see [Automatic mode](#automatic-mode). Rules that you wrote in your own Claude Code settings still count, so things that you allowed there come without a question.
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

## Automatic mode

Every agent asks for everything until you change it. In the team window (**Ekip**) you can choose "Automatic permission" for the whole residence, and in the form of each person "like the residence", "always ask" or "automatic". Before the first time you read what it means. Only this click switches it on. Orders, rules, agents and tools cannot.

It is the own automatic mode of Claude Code, `--permission-mode auto`. The game has no list of allowed commands and never says yes for you. It asks for only two modes, `manual` and `auto`, and never for one that skips the checks.

What the documentation says ([permission modes](https://code.claude.com/docs/en/permission-modes), [the messages of the SDK](https://code.claude.com/docs/en/agent-sdk/typescript), read on 2026-12-31):

- All plans have it. An organization can switch it off. The model must be Opus 4.6 or later, Sonnet 4.6 or later, Haiku 5.5, or a Fable model. If it is not possible, Claude Code starts in manual mode.
- Reading, changes in the project folder and ordinary commands run without a question. That includes a normal `git push` to the repository of the project. A classifier blocks risky steps, for example a force push, `git reset --hard`, deleting files that were there before, or downloading and running code. It can be wrong in both directions.
- A blocked step does **not** come to our permission tool. The agent only hears "no" and goes on with other work. With a permission tool there is no message about it either. The list `permission_denials` in the `result` message is the only sure place.
- After 3 blocks in a row, or 20 in all, Claude Code asks our permission tool again.
- The classifier reads the messages to the agent. If you write yourself that one exact step is allowed, it can let it pass. An order from the coordinator is also a message, so in automatic mode the words of the coordinator can count like yours.

What the game does with it:

- When a turn ends with blocked steps, the agent runs to you and shows each step completely, with the reason from Claude. The result of the work waits until you answer. "Do it and ask me" starts one turn in manual mode: the agent tries the step again and you get the normal permission card. "No" ends it, and a reason goes to the agent. This also survives a restart of the game.
- Requests that still reach our tool, and questions, come to you as before.
- The rules on the boards change only after your yes. In automatic mode Claude Code could start that tool without a question, so `Desk.cs` asks by itself.
- Switching off works in the middle of a turn: the program gets `set_permission_mode`, as the SDK does it. If it does not confirm this in 5 seconds, the game stops the work and tells you. A command that already runs may still finish.
- The first line of every turn says the real mode, and the game shows that one. If Claude did not give the automatic mode, you hear it once and the agent asks for everything. Choose the mode again to try it again.
- The mode is not part of the online building. Nothing about it goes over the network.

Tested with the real program (2.1.358, Sonnet 5.6, one short trial in a made-up project, 0.08 dollars): a new file and a commit without a question, a blocked force push that was only in `permission_denials`, the change to manual between two turns, and then a request for a simple command. Tested only with the pretend program: the change in the middle of a turn, "do it and ask me", an account without the mode, an old version, and a question from the agent in automatic mode.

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
