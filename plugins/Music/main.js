// Latite Music (stock Latite, no client changes): .play <song or link>, .stop, .pause, .volume <0-100>
// Uses mpv + yt-dlp. Install both and put them on PATH (or set the paths below).
//
// How it starts mpv without NativeModule: it writes a tiny hidden .vbs launcher and opens it with os.openUri.

const CONFIG = {
    mpvPath: "mpv",                  // full path if mpv is not on PATH
    ytdlpPath: "yt-dlp",             // full path if yt-dlp is not on PATH
    scriptDir: "C:\\Users\\Public",  // any writable folder for the launcher file
    volume: 70,
    fast: true,                      // resolve with ONE yt-dlp run, then give mpv the direct link (quicker start)
    debug: false                     // true = show a console window with mpv's output (for troubleshooting)
};

const fsLib = require("filesystem");
let pipe = null; // named pipe of the current mpv instance

function say(msg) { clientMessage("\u00a7b[Music]\u00a7r " + msg); }

// Turn a string into a VBScript expression (non-ASCII becomes ChrW so song names in any language survive).
function vbs(s) {
    const parts = [];
    let lit = "";
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c >= 32 && c < 127) lit += (s[i] === '"' ? '""' : s[i]);
        else {
            if (lit) { parts.push('"' + lit + '"'); lit = ""; }
            parts.push("ChrW(" + c + ")");
        }
    }
    if (lit) parts.push('"' + lit + '"');
    return parts.length ? parts.join("&") : '""';
}

// filesystem.write needs a Uint8Array, not a string
function writeText(path, text) {
    const buf = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) buf[i] = text.charCodeAt(i) & 0xFF;
    fsLib.write(path, buf);
}

// Run a command line with no visible window.
function runHidden(cmdline) {
    const file = CONFIG.scriptDir + "\\latite_music_run.vbs";
    writeText(file, "CreateObject(\"WScript.Shell\").Run " + vbs(cmdline) + ", " + (CONFIG.debug ? 1 : 0) + ", False\r\n");
    os.openUri(file);
}

function sendMpv(command) {
    if (!pipe) return false;
    runHidden("cmd /c echo " + JSON.stringify({ command: command }) + ">\\\\.\\pipe\\" + pipe);
    return true;
}

function stopMpv() {
    if (!sendMpv(["quit"])) return false;
    pipe = null;
    return true;
}

function clean(s) { return s.replace(/["%'\r\n]/g, " ").trim().substring(0, 150); }
function isUrl(s) { return /^https?:\/\//i.test(s); }

function quoteIfSpace(p) { return /\s/.test(p) ? "\"" + p + "\"" : p; }

function play(q) {
    stopMpv();
    pipe = "latite-mpv-" + Date.now();
    const exe = quoteIfSpace(CONFIG.mpvPath);
    const ytdlp = quoteIfSpace(CONFIG.ytdlpPath);
    let opts = "--no-config --no-video --force-window=no" + (CONFIG.debug ? "" : " --really-quiet") +
        " --volume=" + CONFIG.volume + " --input-ipc-server=\\\\.\\pipe\\" + pipe;
    let cmd;
    if (CONFIG.fast) {
        // one yt-dlp run (search + extract), then mpv plays the direct audio link
        const target = isUrl(q) ? q : "ytsearch1:" + q;
        const resolve = ytdlp + " -f bestaudio --no-playlist --playlist-items 1 --no-warnings -g \"" + target + "\"";
        cmd = "cmd " + (CONFIG.debug ? "/k" : "/c") + " for /f \"delims=\" %u in ('" + resolve + "') do " +
            exe + " " + opts + " --ytdl=no \"%u\"";
    } else {
        opts += " --ytdl-format=bestaudio";
        if (CONFIG.ytdlpPath !== "yt-dlp") opts += " --script-opts=ytdl_hook-ytdl_path=\"" + CONFIG.ytdlpPath + "\"";
        cmd = exe + " " + opts + " \"" + (isUrl(q) ? q : "ytdl://ytsearch:" + q) + "\"";
        if (CONFIG.debug) cmd = "cmd /k \"" + cmd + "\"";
    }
    runHidden(cmd);
    say("Loading: " + q);
}

function addCmd(name, usage, desc, fn) {
    const c = new Command(name, usage, desc, []);
    c.on("execute", function (label, args, line) {
        try { fn(args); } catch (e) { say("\u00a7cError: " + e.message); }
        return true;
    });
    client.getCommandManager().registerCommand(c);
}

addCmd("play", "<song name or link>", "Play music from YouTube", function (args) {
    const q = clean(args.join(" "));
    if (!q) return say("Usage: " + client.getCommandManager().getPrefix() + "play <song name or link>");
    play(q);
});
addCmd("stop", "", "Stop the music", function () { say(stopMpv() ? "Stopped" : "Nothing playing"); });
addCmd("pause", "", "Pause or resume the music", function () { if (!sendMpv(["cycle", "pause"])) say("Nothing playing"); });
addCmd("volume", "<0-100>", "Set music volume", function (args) {
    const v = parseInt(args[0], 10);
    if (isNaN(v) || v < 0 || v > 100) return say("Usage: volume <0-100>");
    CONFIG.volume = v;
    sendMpv(["set_property", "volume", v]);
    say("Volume " + v);
});

client.on("unload-script", function (ev) {
    if (ev && ev.scriptName && ev.scriptName !== plugin.name) return;
    stopMpv();
});
