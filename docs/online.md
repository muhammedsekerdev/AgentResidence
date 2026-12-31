# The online startup center

People meet in one building. Everybody starts outside, walks in, and takes the lift. Every floor is one company, and a company is there only while its owner is online. The game works without all of this: nothing connects before you press "Bağlan" (connect).

## What goes over the network

The page of the game cannot reach the internet. Only one class in the program does: `game/app/Online.cs`. It knows the messages of `game/server/Wire.cs` and nothing else. The page gives it a wish, and it fills one of these messages. A field that is not in the list has no way out, even if the page has a mistake.

| From you | Fields | Who gets it |
|---|---|---|
| `hello` | version, your name, company name, your look, door open or locked, jokes yes or no, invitation code, a random secret | The server. Others get all of it except the code and the secret |
| `move` | place, x, y, z, turn, pose | People in the same place |
| `go` | which floor | The server, the owner of the floor |
| `plan` | for each office: place, topic, color, floor. For each worker: desk, look. For each thing that you placed: kind, place, turn, color | Only a visitor that you let in |
| `crew` | for each worker: a number, x, z, turn, pose, works or not | Only visitors on your floor |
| `answer`, `door`, `kick`, `block`, `mute`, `jokes`, `slap` | the number of a person, yes or no | The server, and that person if it must know |
| voice | small pieces of sound, only while you hold C | People near you in the same place |

There are two texts that a person writes: the own name and the company name. Both are typed for this. The game does not read them from the Claude account and does not suggest anything from there.

**Never sent**, because no message has a field for it: project names, folders, rules, sticky notes, orders, answers, code, commands, requests, costs, pictures from the screens, browser pages, the names and jobs of the workers, photos, the face made from a photo, and your exact height and weight (they go in steps of five).

- A visitor sees "Ofis 1" on the door and made-up things on the screens. The computer of the visitor invents them.
- A worker who runs to you with a request looks like a worker who runs to you. The card is only on your screen.
- The topic of an office (books, data, shop...) can say a little about a project. You can hide an office: then visitors see a closed "maintenance" wall and get nothing about it.

`game/test/online.cs` proves this. It sits between two games and the server, writes down every message, and checks the fields against the list. The made-up team has marked words in every private place, and none of them may appear.

## The server

One small .NET program, `game/server`. It has no database and writes no names, no positions and no voice to a disk. Everything is gone when people leave.

- **Places.** `plaza` (the square and the entrance hall), `lift`, and one floor for each company. You hear about a person only in your own place.
- **The server decides, not the game.** It keeps who is where, who was let in, who is blocked. A changed game cannot walk into a locked floor: it gets no plan, no positions and no voice from there.
- **The same code runs in the .exe.** The button "Bu bilgisayarda dene" starts the server inside the game, only for this computer (127.0.0.1).

## Doors

The door of a company is locked at the start. The lift stops, you press F to knock, and the owner sees a card: let in, or not. If nobody answers in 60 seconds, the lift is free again. With an open door you walk in. The owner can send a visitor out. After that this visitor cannot knock for ten minutes.

## Voice

Hold C to talk. The microphone is off at all other times, and the first time Windows asks for your permission. The voice is loud next to you and gone after 14 metres. A wall makes it weaker.

| | Through the server (chosen) | From person to person (WebRTC) |
|---|---|---|
| Who sees your IP address | Only the server | Everybody who hears you |
| Who could listen | The person who runs the server, technically. It saves nothing | Nobody in the middle |
| Data for one speaker and 10 listeners, 24 kbit a second | You send 3 kB a second, the server sends 30 kB | You send 30 kB a second |
| Works behind every router | Yes | No, some need an extra relay server |
| What the page needs | Nothing, the wall stays | The page must reach the internet |

## Names and abuse

- Names: 2 to 24 letters, numbers, spaces and `.-_'&`. Invisible letters are refused. Two companies cannot have the same name at the same time.
- **Mute**: the server does not send you that voice any more. **Block**: you do not see or hear each other at all, also on other days. **Kick**: out of your floor. **Lock**: nobody comes in without your yes.
- The person who runs the server can ban a person and can ask for an invitation code.
- Limits: a message has at most 4 kB (a plan 32 kB), a piece of voice 1 kB. Every kind of message has its own limit for each second. A game that sends too much is closed. At most 64 people, 8 from one address.
- The game does not trust the server and other people: it accepts only known words and numbers in a known range, and shows names as text.
- The random secret makes a number that stays the same, so a block works tomorrow too. The server never shows the secret.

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
