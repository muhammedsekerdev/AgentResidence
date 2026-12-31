# Speed

The target is a GTX 1050 Ti with 300 frames a second. One frame may take 3.3 ms.

## Measured

31 December 2026, the whole residence: your room, the corridor and three offices with ten people. A frame has 170,000 to 410,000 triangles and 45 to 180 draws, because only the rooms that you can see are drawn.

| Level | Pixels | RTX 5060 Laptop | Intel graphics in the processor |
|---|---|---|---|
| Low | 1333x750 | 630 to 1,670 frames a second | 4.8 to 7.0 ms, 92 to 124 frames a second |
| Medium | 1920x1080 | 540 to 1,380 | 8.2 to 12.7 ms, 58 to 77 |
| High | 1920x1080 | 325 to 540 | not measured |

The slowest place is the long look through the corridor. The frames on the RTX were counted without a limit, on the Intel card with the normal limit of the screen. Without the limit the test stopped on the Intel card, and we do not know why yet.

While offices are built, the game goes on, but a few frames are slow: up to 0.5 seconds on the RTX. The middle frame takes 6.9 ms.

A full office with 12 people, seen from the back of the room, medium with 1600x900 pixels:

| | 5 people | 12 people |
|---|---|---|
| Triangles, draws | 218,000, 48 | 410,000, 75 |
| RTX 5060 Laptop, no limit | 0.20 ms on the card, 1,850 frames a second | 0.26 ms, 1,020 |
| Intel graphics | 6.0 ms on the card | 7.7 ms |

The light of a big office is calculated once and saved. It takes 30 to 50 seconds on the RTX and about 5 minutes on the Intel graphics. The old room stays open in this time.

## GTX 1050 Ti: a guess, not a test

We do not have this card. It is roughly 4 to 5 times slower than the RTX and 4 to 5 times faster than the Intel graphics. From both sides, medium comes to about 2 to 3 ms and low to about 1 to 2 ms. So low should reach 300, and medium is close to the limit.

At the first start the app times a few frames. If the card needs more than 3 ms, it takes "low". You can always choose another level.

Your screen cannot show more frames than its hertz. The normal setting follows the screen. The button "Sınırsız" removes the limit, to test the speed.

## How it got fast

The first version needed 12 to 35 ms on the RTX, because it calculated light, shadows and reflections for every frame.

- Light is calculated once, by following light rays on the graphics card. It takes about 10 seconds for one time of the day in the best quality on the RTX, and becomes a picture of about 1 MB. A new office uses fewer rays and is ready after 10 to 15 seconds, while you go on playing.
- Reflections come from one small picture of each room.
- Only the rooms that you can see through doors and glass are drawn.
- All parts with the same look are one draw.
- A person is three draws and a soft shadow. The dark line around people is drawn only when they are near.
- The code on the small screens moves in the shader. The big screens are drawn again only when their text changes.
- When you use another program, the game draws at most 31 frames a second.

For more rooms: use simpler people when they are far away.

## The program

One `.exe` of 74 MB, with .NET and all files inside. The light of the rooms is 28 MB of it, and 10 MB of that is the online building. Bigger art files make it bigger by almost their full size, because pictures are already compressed.

From start to the first picture: 7 to 8 seconds the first time, about 4 seconds later. More than half of this is the browser part of Windows.

## The online building

Measured on 2026-12-31 in 1920x1080 on low, without a limit, while other programs used 76% of the processor: the square 957 frames a second on the RTX 5060 laptop and 159 on the Intel card, the entrance hall 1,065 and 209, the lift 947 and 230. A visited floor is drawn like your own. We did not measure a square full of people, and nothing on a GTX 1050 Ti.

The light of the square, the entrance and the lift adds 10 MB to the program.

## How to measure again

```
cd game/web && npm ci && cd ..
dotnet build app
app/bin/Debug/net10.0-windows/win-x64/AgentResidence.exe --shot <folder> --gpu high --unlimited --query "shot=desk.day.medium,office.evening.high"
app/bin/Debug/net10.0-windows/win-x64/AgentResidence.exe --shot <folder> --query check
```

The first one writes pictures and times to the folder. The second one plays the game alone and checks walking, visits and keys. After a change in the room, start with `--query bake` and copy the `light` files from the folder to `web/assets/light`.
