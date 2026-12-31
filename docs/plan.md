# Plan

## Decided

- C# + WebView2 + Three.js. One `.exe`, free and open source.
- You walk around in first person. Each project has its own office room, and all rooms are in one residence.
- Speed is more important than effects. The target is a GTX 1050 Ti with 300 frames a second. See [speed.md](speed.md).
- The look is anime people in an office that feels real.
- An agent can be a talk that you already have in Claude Code. The game and Claude Code use the same talk. Hooks are a separate question for later.
- Finished work goes up: worker, coordinator, head coordinator, you. Requests and questions come to you directly.
- The manager talks with ready sentences. A model runs only when you write, or when you press "Özet ver" (give a summary).
- The app never says yes to a permission request. It shows all details and you decide.

## Now

- **Real agents.** Every person except you is one Claude Code session on your computer. Nothing starts before you write something and say yes to the folder of the project. See [connection.md](connection.md).
- **Orders.** The coordinator of the project gets your words, splits the work, and gives the parts to the workers. When all parts are ready, the coordinator checks them and tells the head coordinator. The head coordinator walks to you and says the project, the name and the report. Reports that come close together come in one visit. A job that stopped with an error goes the same way, and you can start it again from the card. If there is no head coordinator, the coordinator comes.
- **Requests.** A worker who needs your permission runs to you. The card shows the whole command or the whole change. You say yes or no, and you can write why. Questions come with ready answers and a place for your own.
- **Automatic mode.** At the start every agent asks for everything. In the team list you can choose the automatic mode of Claude Code, for everybody or for one person. Then ordinary work goes on without a question, and an agent runs to you only for a step that Claude blocked, or for a request from Claude. Nothing of a blocked step is done before your yes. You can switch it off at any moment. See [connection.md](connection.md#automatic-mode).
- **Talk.** Press T in front of somebody, or use the team list. You can also stop a job or ask for a summary.
- **Screens** show the changed lines, the terminal, the pictures and the words of that agent. After the game starts again they are empty until the agent works.
- **The next day.** The talks go on where they stopped. Work that was cut off starts again only after your yes.

- **Answer.** Whoever says something to you gets a button "Answer" (Y): on the card, and next to words that are for you. It opens the talk window with what you heard. A request is not decided by this, it is there again after the talk.
- **The computer on your desk** shows every agent under the name of the project, with a title: the job that you wrote, or the title of the talk from Claude. An orange number says where somebody waits for you. You can talk to them or stop them there. It also has a real browser with tabs, an address line and a history. When somebody comes, the card is next to the page. Escape or "Look around" brings you back to your chair, and a click on the screen opens the same window again: the same page, with the word that you did not finish.
- **The television** in your room opens YouTube or another page. The camera goes near and the picture fills the window. When somebody comes, the video goes on in a small window, and after your answer it is big again. You can also leave it on the wall: it plays there, and it is less loud when you walk away.
- **The board with the costs** on the wall: today, the last seven days, every agent, and how full your Claude plan is.
- **The first day.** You describe yourself and the head coordinator, then mark your projects in a list. The app reads this list from the folders of Claude Code on your computer: only the name, the path and one sentence of the README. You can add another folder or write by hand.
- **Offices.** Each project gets its own room. Your answers choose the topic, color and floor. There are six topics: books and travel, strategy and games, learning, shop, data and finance, general. The game stays open while the rooms are built: first you wait in your room, and the "maintenance" wall of each office goes away when it is ready.
- **Big teams.** An office has room for 12 people: one coordinator and eleven workers. Up to five people have the normal room. With more people the same room gets long tables, with 8 or 11 places for workers. The game builds it again while everybody works on. When a team is smaller at the next start of the game, it gets its small room back.
- **"Böyle devam et".** An office with a coordinator is complete, also without workers: then the coordinator does the work alone. If you do not want new people, press this button. The game does not ask again for this office. You can add people later in the team list.
- **Another coordinator.** "Koordinatör yap" in the team list makes a worker the coordinator. The old coordinator goes on as a worker. Both keep their talk.
- **Your room** is for the whole residence. The head coordinator works there, and there is a tall mirror.
- **New people** get ready behind the door of the break room. The sign shows the name. Then they walk to their desk.
- **Moving.** Space jumps, and you get faster if you hold it. Tab turns the mouse pointer on and off, so you can use the buttons and the big screens. In your chair the mouse turns your head too: look at the computer or the television and click. E or W A S D gets you up.
- **The mouse pointer** is drawn for the game, see `cursors.css`. Web pages in the computer and the television keep their own.
- **Kitchen** in the corridor, with a double teapot and thin tea glasses.
- **Tea.** Take a glass in the kitchen with F. Walk slowly: running and jumping spill it. A left click throws the glass. It breaks, and a person who is hit shouts. Wet places and broken glass go away by themselves.
- **Talks from Claude Code** can become agents, with their title, their memory and their old messages. The list also shows the talks of the folders inside your project and of the folder around it, see [connection.md](connection.md). New agents are possible too. You can change the look, the clothes and the job of everybody later.
- **An office from your words.** Do not choose a topic, just describe the project: Claude makes a plan for the room and the game builds it.
- **Rules.** Press F at the white board, or write "kural ekle: ..." or "kural sil: 2" to a coordinator.
- **Names.** Come near to somebody and you see the name and the job.
- **The time outside** is the real time in Central Europe, with the sun where it is at that hour. You can also choose day, evening or night.
- **Your own things.** Press B and put sixteen kinds of things where you want: televisions, sofas, shelves, plants, tea tables and more. Doors, desks and ways stay free. See `things.js`.
- **The slap.** Q slaps the person in front of you, and you see your own arm. Four of five slaps land on the back of the neck, the others on the cheek. The hand goes to the exact place, see `reach.js`. In the team list you can let one person slap another, or you. Who slaps and has no work takes a break of one minute. Work goes on.
- **Crouching.** Ctrl. A crouched jump is faster, and you turn quicker in the air.
- **The town outside** can be the first town or New Belgrade: long concrete houses, towers, much green, and a boulevard with a tram. The buttons are next to the quality. Only the chosen town is made, and it changes while you play. Online, everybody sees the own choice. The light files are always made with the first town; the light of an office that you build while you play comes from the town that is outside then. See `belgrade.js`.
- **Out of the window.** Jump at a window to the town faster than 9 m/s (hold Ctrl, Space and W) and it breaks: you fly over the town. You never stand still: you always fly where you look, with 14 m/s. W is 24, Shift 42, S 7 (the slowest). A D, Space and Ctrl bend the way. A wall leads you along or up, the street and the highest place make the way flat, and the end of the town turns you. When the mouse is free or a card is open, you fly in a slow circle. R brings you back at once, or fly at any window of a room that is open to you: it breaks at every speed, and you stand in that room. Offices that are not ready, other floors and other houses are solid. The glass is new some seconds after you are inside, but never while you stand beside it. People who want you wait at the window. While you are connected to the online building, the glass holds. The rooms and their light files do not change: the other side of the town, the floors of our building, trees and cars are drawn only while you fly. They are made in small steps when you begin to walk, so the first broken window does not stop the picture. See `fly.js`.
- **The online building.** Meet other people in a square, take the lift, knock, visit an office, talk with C. Nobody sees your work. It runs on one computer for now. See [online.md](online.md).
- **Turkish and English.** All words are in one file, `words.js`.

## First version

1. **Projects.** Choose projects. Each one becomes an office.
2. **A new office.** The app asks a few questions about the project and builds a room for its topic. While the first office is built, you wait in your room and the door stays closed. The light of the room is calculated in this time.
3. **Waiting is not boring.** You see the work through the window and there is a small game on the desk. Now and then the tea lady comes and asks if you want tea.
4. **People.** Every person except you is one real Claude Code agent: the screen shows the code of that agent, and permission requests and orders belong to that agent. The team file keeps one place for the session of each person. One coordinator and up to eleven workers in an office, and one head coordinator in your room. "Automatic" gives everybody a look, or you choose hair and clothes.
   Give a photo of a person, height and weight, and a sentence like "bigger eyes, thick eyebrows": the drawing tries to look like that person, in the style of the game. Your sentence is more important than the photo. The photo stays on this computer. Claude must look at the photo for this, so it works after the connection to Claude Code, and the app asks before it sends the photo.
5. **Work.** Call a worker and give a task. Permission requests and questions show all details.
6. **Morning meeting, waiting line, room light.** The manager tells what happened. People who need you wait in a line. The light of a room shows its state.
7. **Rules on the wall.** The lobby board shows your general rules (your own `CLAUDE.md`), the office board shows the rules of the project, and sticky notes show the rules for one agent.
8. **Work on the computers.** Every agent has a big screen. While it writes code, the screen shows the lines it changes now. Screenshots and videos that an agent makes are shown on the screen of that agent, one after another. Go near and press "Yakınlaştır" (zoom): look at the picture with the mouse, or watch the video with sound.
9. **Free time.** An agent without work goes to the lobby at random times, sits and drinks tea. After a longer time without work it goes to the terrace for tea and a cigarette. All tea is in thin Turkish tea glasses.
10. **The slap.** A slap with a good animation. If the agent who slaps has no work, nobody can call it or give it new work for one minute. If it has work, the work goes on. Real work never stops because of the game.
11. Close the app, open it the next day, go on.
12. **Two languages.** Turkish and English for menus, questions, signs and speech. The names and rules that you write stay as they are.

Ideas that would make the game more useful than a list of sessions:

- **Morning meeting with real news.** The coordinators come one after another and say what was finished yesterday, what is open, and what they need from you.
- **A shelf for finished work.** Every finished job is a box. Open it to see the changed code and the pictures, and send it back if you do not like it.

Later in the online building, not started: a real server, a way to report somebody and a list of bad words, games in the office such as table football and a console with a free kick contest, a shared tea break on the terrace, and a hall for a "demo day" where every company shows something that it chose itself.

Later: a "do not disturb" sign, a file in the hand of the person who asks, a knock on the door, a red light at the desk after an error, sounds, answers for sessions from other places, your own VRM character.

## Why not Unity

| | C# + WebView2 + Three.js | Godot 4 + C# | Unity |
|---|---|---|---|
| License | MIT for Three.js | MIT | Closed, free below 200,000 USD a year |
| To download first | about 10 MB + 18 MB | 96 MB editor, 1.1 GB export files | Big editor and an account |
| One `.exe` | Yes, see [speed.md](speed.md) | Not confirmed for C# | No, it makes a folder with files |
| Text, code, long requests | Best, it is HTML | Possible, more work | Possible, more work |
| Walking and animation | We write them | Best | Best |
| Talk to Claude Code | C#, tested | C#, the same code | Older .NET, not tested |

We did not test Unity or Godot, so we have no speed numbers for them. The first scene here was slow because it calculated all light and shadows again and again. That would be slow in every engine.

If walking or animation becomes too hard here, Godot is the next choice. The code that talks to Claude Code stays the same. The rooms, the people and all windows with text must be made again.

## Art

- Everything in the sample is made by our own code. No model, picture or sound was downloaded.
- We do not use VRoid parts: their terms need a separate license for apps where people combine parts into new characters.
- If we need ready models later, we take only CC0 or clearly allowed ones, ask first, and write them in `CREDITS.md`.
- The people in the app are adults, wear office clothes, and do not look like a known character. A player can describe a real person, for example themselves. That description and the photo stay on the player's computer. Use the look of another person only if this person agrees.
