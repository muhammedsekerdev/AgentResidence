# The online startup center

People meet in one building. Everybody starts outside, walks in, and takes the lift. Every floor is one company, and a company is there only while its owner is online. The game works without all of this: nothing connects before you press "Bağlan" (connect).

**State:** built, and tested with two games on one computer. Not tested yet: the real internet, a real microphone, and people who listen with their ears.

| Key | |
|---|---|
| F at a lift | Connect, or take the lift. In front of a locked door: knock |
| 0 to 9 in the lift | Choose a floor, or click it |
| C, hold it | Talk |
| P | People near you, mute, block, send out, your door, hidden offices, leave the building |
| Q | Slap, only if both said yes |

You work as before while you are online. A request of an agent comes as a card wherever you are, and nobody else sees it.

## What goes over the network

The page of the game cannot reach the internet. Only one class in the program does: `game/app/Online.cs`. It knows the messages of `game/server/Wire.cs` and nothing else. The page gives it a wish, and it fills one of these messages. A field that is not in the list has no way out, even if the page has a mistake.

| From you | Fields | Who gets it |
|---|---|---|
| `hello` | version, your name, company name, your look, door open or locked, jokes yes or no, invitation code, a random secret, the numbers of people you blocked | The server. Others get your name, company, look and jokes yes or no |
| `move` | x, y, z, turn, pose. The server knows the place | People in the same place |
| `go` | which floor | The server, the owner of the floor |
| `plan` | for each office: place, topic, color, floor, number of desks if it is a big one (up to 11 for workers). For each worker: desk, look. For each thing that you placed: kind, place, turn, color | Only a visitor that you let in |
| `crew` | for each worker: a number, x, z, turn, pose | Only visitors on your floor |
| `answer`, `door`, `kick`, `block`, `mute`, `jokes`, `slap` | the number of a person, yes or no | The server, and that person if it must know |
| voice | small pieces of sound, only while you hold C | People near you in the same place |

There are two texts that a person writes: the own name and the company name. Both are typed for this. The game does not read them from the Claude account and does not suggest anything from there.

**Never sent**, because no message has a field for it: project names, folders, rules, sticky notes, orders, answers, code, commands, requests, costs, pictures from the screens, browser pages, the names and jobs of the workers, photos, the face made from a photo, and your exact height and weight (they go in steps of five).

- A visitor sees "Ofis 1" on the door and made-up things on the screens. The computer of the visitor invents them.
- A worker who runs to you with a request looks like a worker who runs to you. The card is only on your screen.
- The topic of an office (books, data, shop...) can say a little about a project. An office that Claude drew from your words shows much more, so a visitor gets a plain office with the same desks and colors, and the plan stays with you. You can also hide an office: then visitors see a closed "maintenance" wall and get nothing about it.

### The proof

`game/test/online.cs` sits between two games and the server and writes down every message, with the headers. In the test the two games do everything: meet, knock, visit, walk, slap, talk, send out. The made-up team has a marked word in every private place: project name, sentence, folder, rules, names, jobs, photo, wish, orders. Then the test checks two things: every field is in a list that was written by hand, and no marked word is there. The list in the test does not come from `Wire.cs`, so a new field makes the test fail until a person allows it.

Last run on 2026-12-31: 360 messages of 21 kinds and 1,561 pieces of voice. Only fields of the list, no marked word. With a wrong field put in by hand, the test fails, as it should.

```
cd game
dotnet build test/online.cs -o build/online
build/online/online.exe rules
build/online/online.exe words web/src
build/online/online.exe tap 47630 wire.txt        (keep it open, then start two games)
app/.../AgentResidence.exe --shot c --query "check=online&online=big"        (offices with 4, 8 and 11 desks for a visitor)
app/.../AgentResidence.exe --shot a --home a --query "check=online&online=host&voice&server=127.0.0.1:47630"
app/.../AgentResidence.exe --shot b --home b --query "check=online&online=guest&voice&server=127.0.0.1:47630"
build/online/online.exe wire wire.txt GIZLI
```

## The server

One small .NET program, `game/server`. It has no database and writes no names, no positions and no voice to a disk. Everything is gone when people leave. Two small files stay: a random number of the server, and the numbers of banned people.

- **Places.** `plaza` (the square and the entrance hall), `lift`, and one floor for each company. You hear about a person only in your own place.
- **The server decides, not the game.** It keeps who is where, who was let in, who is blocked. A changed game cannot walk into a locked floor: it gets no plan, no positions and no voice from there.
- **The same code runs in the .exe.** The button "Bu bilgisayarda dene" starts the server inside the game, only for this computer (127.0.0.1).

## Doors

The door of a company is locked at the start. The lift stops, you press F to knock, and the owner sees a card: let in, or not. If nobody answers in 60 seconds, the lift is free again. With an open door you walk in. The owner can send a visitor out. After that this visitor cannot knock for ten minutes.

## Voice

Hold C to talk. Nothing is sent at other times. The microphone opens when you press C the first time, then you are asked for permission, and it closes 20 seconds after you stop talking. The sound is Opus with 28 kbit a second, in pieces of 20 milliseconds. The voice is loud next to you and gone after 14 metres. A wall makes it weaker.

| | Through the server (chosen) | From person to person (WebRTC) |
|---|---|---|
| Who sees your IP address | Only the server | Everybody who hears you |
| Who could listen | The person who runs the server, technically. It saves nothing | Nobody in the middle |
| Data for one speaker and 10 listeners, 28 kbit a second | You send 3.5 kB a second, the server sends 35 kB | You send 35 kB a second |
| Works behind every router | Yes | No, some need an extra relay server |
| What the page needs | Nothing, the wall stays | The page must reach the internet |

## Names and abuse

- Names: 2 to 24 letters, numbers, spaces and `.-_'&`. Invisible letters are refused. Two companies cannot have the same name at the same time.
- **Mute**: the server does not send you that voice any more. **Block**: you do not see or hear each other at all, also on other days. **Kick**: out of your floor. **Lock**: nobody comes in without your yes.
- The person who runs the server can ban a person and can ask for an invitation code.
- Limits: a message has at most 4 kB (a plan 64 kB), a piece of voice 1 kB. Every kind of message has its own limit for each second. A game that sends too much is closed. At most 64 people, 8 from one address.
- The game does not trust the server and other people: it accepts only known words and numbers in a known range, and shows names as text.
- The random secret makes a number that stays the same, so a block works tomorrow too. The server never shows the secret.

The program that runs a real server: `server --port 47620 --code <code> --folder <folder> --proxy`. Another program in front of it, for example Caddy, makes the encryption. The game refuses an address without encryption, except on this computer.

Not there yet: a way to report somebody, and a list of bad words. For a server that is open to everybody we need both.

## Slaps between real people

Both must have "Şakalara açığım" (I am open to jokes) switched on. It is off at the start. The server checks it, the distance, and the time since the last one.

## What it costs

One person needs about 1 kB a second without voice. An evening with 20 people who talk a lot is below 2 GB. The smallest rented server is enough: about 4 to 6 euro a month in 2026, plus about 10 euro a year for a name like example.com. Prices come from comparison pages and change, so look again before you rent. The encryption (TLS) is free with Let's Encrypt.

Nothing is rented and nothing is open to the internet now.

## Questions for the owner of the game

1. Where does the server run? Suggestion: a small rented server in Europe, later. Until then this computer.
2. Voice through the server or from person to person? Suggestion: through the server, so nobody sees your IP address.
3. Open to everybody, or with an invitation code? Suggestion: with a code first.
4. Slaps between real people? Suggestion: only if both said yes.
