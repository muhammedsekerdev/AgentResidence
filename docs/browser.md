# The browser in the game

The computer and the television use a second WebView2 (`game/app/Web.cs`). It is separate from the game:

- It has its own folder, `%LOCALAPPDATA%\AgentResidence\Browser`, and its own process. The game page still cannot reach the internet.
- A web page has no way to talk to the game or to the agents. Only `http` and `https` pages are opened.
- Your history, cookies and sign-ins stay in that folder. You can delete the history, or everything, on the history page.
- Open tabs come back too, after a normal end and after a crash. Some sites give you a sign-in that ends when a browser is closed. The game keeps these for 30 days, so you do not sign in again every day.
- We do not read the history or the cookies of Chrome. Chrome locks them for other programs, and they hold your open sign-ins. You sign in once in the game instead.

The browser lies over the window as its own layer, so the page only says where it is. When the film is on the wall, the browser works behind the game and sends small pictures, and only while you can see the television.

A page may go to full screen only after your own click. So for the small window and the wall we make the page bigger until the video fills it.

Tested on 2026-12-31: made-up pages (`game/test/site.cjs`), and one free film on YouTube. In 1920x1080 on low, the film did not make the game slower (RTX 5060 laptop, more than 1,000 frames a second with and without it).

Not tested: sign-in to Google in this browser (Google refuses some built-in browsers), the sound by ear, and films with copy protection.
