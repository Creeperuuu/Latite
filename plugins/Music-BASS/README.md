# Latite Music-BASS plugin (needs the patched client)

Commands (default prefix `.`): `.play <song or link>`, `.stop`, `.pause`, `.volume <0-100>`, `.musicbackend <mpv|bass>`

## Setup
1. Use the Latite build from branch `scripting-unrestricted` (it adds the Plugin Trust module and lets trusted plugins use NativeModule).
2. Copy this `Music-BASS` folder into your Latite plugins folder, then in the ClickGUI open **Plugin Trust** (Game tab) and type `Music-BASS`.
3. mpv backend (default): install `mpv` and `yt-dlp` and put both on PATH (or set `mpvPath` / `ytdlpPath` at the top of `main.js`).
4. BASS backend: put the 64-bit `bass.dll` (and optionally `bass_aac.dll`, needed for YouTube m4a audio) somewhere and set `bassPath` / `bassAacPath` in `main.js`. Then run `.musicbackend bass`.

## Notes
- `.stop` / `.pause` / `.volume` with mpv talk to mpv over a named pipe; if that fails, `.stop` falls back to `taskkill /IM mpv.exe`.
- Untested against a live game: expect to adjust things on first run.
