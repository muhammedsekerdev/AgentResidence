# Speed

The target is a GTX 1050 Ti with 300 frames a second. One frame may take 3.3 ms.

## Measured

31 December 2026, one office with two people, about 170,000 to 205,000 triangles and 41 to 65 draws in a frame.

| Level | Pixels | RTX 5060 Laptop | Intel graphics in the processor |
|---|---|---|---|
| Low | 1333x750 | 0.2 ms, about 1,900 frames a second | 6.6 to 7.0 ms, about 100 |
| Medium | 1920x1080 | 0.2 to 0.5 ms, 1,000 to 2,100 | 10.3 to 12.5 ms, about 60 |
| High | 1920x1080 | 230 to 560 frames a second | not measured |

The time is what the graphics card needs for one frame. The frames on the RTX were counted without a limit, on the Intel card with the normal limit of the screen.

## GTX 1050 Ti: a guess, not a test

We do not have this card. It is roughly 4 to 5 times slower than the RTX and 4 to 5 times faster than the Intel graphics. From both sides, medium comes to about 2 to 3 ms and low to about 1 to 2 ms. So low should reach 300, and medium is close to the limit.

At the first start the app times a few frames. If the card needs more than 3 ms, it takes "low". You can always choose another level.

Your screen cannot show more frames than its hertz. The normal setting follows the screen. The button "Sınırsız" removes the limit, to test the speed.

## How it got fast

The first version needed 12 to 35 ms on the RTX, because it calculated light, shadows and reflections for every frame.

- Light is calculated once, by following light rays on the graphics card. It takes 6 to 8 seconds for one time of the day on the RTX and becomes a picture of 1.5 MB. A new office can do this while you wait in the manager's room.
- Reflections come from one small picture of each room.
- The room has 120,000 triangles. The first version drew up to 2.6 million in a frame.
- All parts with the same look are one draw.
- A person is three draws and a soft shadow. The dark line around people is drawn only when they are near.
- The code on the small screens moves in the shader. The big screens are drawn again only when their text changes.
- When you use another program, the game draws at most 31 frames a second.

For more rooms: draw only the rooms you can see, use simpler people when they are far, and keep one light picture for each room.

## The program

One `.exe` of 57 MB, with .NET and all files inside. Our art is 4.6 MB of it. Bigger art files make it bigger by almost their full size, because pictures are already compressed.

From start to the first picture: 7 to 8 seconds the first time, about 4 seconds later. More than half of this is the browser part of Windows.

## How to measure again

```
cd game/web && npm ci && cd ..
dotnet build app
app/bin/Debug/net10.0-windows/win-x64/AgentResidence.exe --shot <folder> --gpu high --unlimited --query "shot=desk.day.medium,office.evening.high"
app/bin/Debug/net10.0-windows/win-x64/AgentResidence.exe --shot <folder> --query check
```

The first one writes pictures and times to the folder. The second one plays the game alone and checks walking, visits and keys. After a change in the room, start with `--query bake` and copy the `light` files from the folder to `web/assets`.
