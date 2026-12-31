# Plan

## Decided

- C# + WebView2 + Three.js. One `.exe`, free and open source.
- You walk around in first person. Each project has its own office room, and all rooms are in one residence.
- Speed is more important than effects. The target is a GTX 1050 Ti with 300 frames a second. See [speed.md](speed.md).
- The look is anime people in an office that feels real.
- Sessions that were opened outside the app are only shown, as "working outside". Hooks are a separate question for later.
- The manager talks with ready sentences. A model runs only when you write, or when you press "Özet ver" (give a summary).
- The app never says yes to a permission request. It shows all details and you decide.

## Now

Real agents are not connected yet: news, requests, orders and the code on the screens are samples.

- **The first day.** You describe yourself and the head coordinator, then mark your projects in a list. The app reads this list from the folders of Claude Code on your computer: only the name, the path and one sentence of the README. You can add another folder or write by hand.
- **Offices.** Each project gets its own room. Your answers choose the topic, color and floor. There are six topics: books and travel, strategy and games, learning, shop, data and finance, general. The game stays open while the rooms are built: first you wait in your room, and the "maintenance" wall of each office goes away when it is ready.
- **Your room** is for the whole residence. The head coordinator works there, and there is a tall mirror.
- **New people** get ready behind the door of the break room. The sign shows the name. Then they walk to their desk.
- **Orders** go from you to the head coordinator, then to the coordinator of the project, then to the workers.
- **Moving.** Space jumps, and you get faster if you hold it. Tab turns the mouse pointer on and off, so you can use the buttons and the big screens.
- **Kitchen** in the corridor, with a double teapot and thin tea glasses.
- **Turkish and English.** All words are in one file, `words.js`.

## First version

1. **Projects.** Choose projects. Each one becomes an office.
2. **A new office.** The app asks a few questions about the project and builds a room for its topic. While the first office is built, you wait in your room and the door stays closed. The light of the room is calculated in this time.
3. **Waiting is not boring.** You see the work through the window and there is a small game on the desk. Now and then the tea lady comes and asks if you want tea.
4. **People.** Every person except you is one real Claude Code agent: the screen shows the code of that agent, and permission requests and orders belong to that agent. The team file keeps one place for the session of each person. One coordinator and up to four workers in an office, and one head coordinator in your room. "Automatic" gives everybody a look, or you choose hair and clothes.
   Give a photo of a person, height and weight, and a sentence like "bigger eyes, thick eyebrows": the drawing tries to look like that person, in the style of the game. Your sentence is more important than the photo. The photo stays on this computer. Claude must look at the photo for this, so it works after the connection to Claude Code, and the app asks before it sends the photo.
5. **Work.** Call a worker and give a task. Permission requests and questions show all details.
6. **Morning meeting, waiting line, room light.** The manager tells what happened. People who need you wait in a line. The light of a room shows its state.
7. **Rules on the wall.** The lobby board shows your general rules (your own `CLAUDE.md`), the office board shows the rules of the project, and sticky notes show the rules for one agent.
8. **Work on the computers.** Every agent has a big screen. While it writes code, the screen shows the lines it changes now. The sample shows made-up code. Screenshots and videos that an agent makes are shown on the screen of that agent, one after another. Go near and press "Yakınlaştır" (zoom): look at the picture with the mouse, or watch the video with sound.
9. **Free time.** An agent without work goes to the lobby at random times, sits and drinks tea. After a longer time without work it goes to the terrace for tea and a cigarette. All tea is in thin Turkish tea glasses.
10. **The slap.** A slap with a good animation. If the agent who slaps has no work, nobody can call it or give it new work for one minute. If it has work, the work goes on. Real work never stops because of the game.
11. Close the app, open it the next day, go on.
12. **Two languages.** Turkish and English for menus, questions, signs and speech. The names and rules that you write stay as they are.

Later: a shelf for finished work, a "do not disturb" sign, a file in the hand of the person who asks, a knock on the door, a red light at the desk after an error, sounds, moving furniture, answers for sessions from other places, your own VRM character.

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
