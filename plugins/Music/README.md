# Latite Music (works on stock Latite)

Commands (prefix `.`): `.play <song or link>`, `.stop`, `.pause`, `.volume <0-100>`

1. Install **mpv** and **yt-dlp** and add both to PATH (or set `mpvPath` / `ytdlpPath` at the top of `main.js`).
2. Copy the `Music` folder into your Latite plugins folder and load it.
3. In game: `.play never gonna give you up`

It starts mpv by writing a hidden `.vbs` launcher to `C:\Users\Public` and opening it with `os.openUri`, so no client changes or trusting are needed.
Playing through BASS is not possible this way (loading `bass.dll` needs NativeModule); see `../Music-BASS`.
