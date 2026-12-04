# Playman Beach Volley mobile player

**[Play in your mobile browser](https://sopetine.github.io/playman-mobile-player/)**

Open the original **Playman Beach Volley 240 × 320 W760i v1.1.19** JAR on the first visit. The page remembers the selected file in this browser. Return visits start the game automatically. Use the touch keypad and the two soft keys to play.

This is Phase 1, with the original Java ME game and its original physics running locally in the browser. The game JAR stays on the device. The player checks its SHA-256 digest before launching. The matching build has digest `832eb4d05ba723a06c6b40469f808cbb534a835384bc1d1a1e3862fd10a08d8f`. The JAR manifest supplies the launch information.

The keypad sends the original Java ME button events. The upper teammate uses **1** and **3** to move, and the lower teammate uses **4** and **6**. **Select** and **Back** map to the left and right soft keys. The in-game Help shows the rest of the controls.

Online multiplayer belongs to Phase 2. The original engine already accepts movement commands for both sides. Four-player work will also need to route serves and shots from four clients and verify a complete match.

## Run locally

Run `python3 -m http.server 8000` from this directory and open `http://localhost:8000`. The player needs an internet connection to load the [FreeJ2ME-Plus](https://github.com/TASEmulators/freej2me-plus) web build and the [CheerpJ community runtime](https://cheerpj.com/docs/licensing.html). The original Playman game is by Mr. Goodliving.
