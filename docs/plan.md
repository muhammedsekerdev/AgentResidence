# Plan

Status: a proposal. It is not decided yet.

## Technology

| | C# + WebView2 + Three.js | Godot 4 + C# | Unity |
|---|---|---|---|
| License | MIT for Three.js | MIT | Closed, free below 200,000 USD a year |
| To download first | about 10 MB + 18 MB | 96 MB editor, 1.1 GB export files | Big editor and an account |
| One `.exe` | Planned, not tested | Not confirmed for C# | No, it makes a folder with files |
| Text, code, long requests | Best, it is HTML | Possible, more work | Possible, more work |
| Game tools (animation, free walking) | We write them | Best | Best |
| Talk to Claude Code | C#, tested | C#, the same code | Older .NET, not tested |

Proposal: C# + WebView2 + Three.js. The Agent SDK is only for TypeScript and Python, but we do not need it: the connection test works in plain C#.

The look test needs 6.6 ms for one frame (1280x960, Intel UHD graphics, no library). The limit for 60 frames a second is 16.7 ms.

WebView2 is a part of Windows 11. It can be missing on some computers, so the app must check it.

## First version

1. Choose projects. Each one becomes an office.
2. One manager and up to four workers in an office. "Automatic" gives everybody a look, or you choose hair and clothes.
3. See the residence from above: working, free, waiting.
4. Sit at the desk. The manager tells the news. Call a worker and give a task.
5. Permission requests and questions come to the desk with all details. You say yes or no.
6. Close the app, open it the next day, go on.

Later: free walking, sounds, moving furniture, answers for sessions from other places.
