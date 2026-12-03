// Latite Music: .play <song or url>, .stop, .pause, .volume <0-100>, .musicbackend <mpv|bass>
// Needs NativeModule, so the plugin folder name ("Music-BASS") must be listed in the Plugin Trust module.

const CONFIG = {
    backend: "mpv",                      // "mpv" or "bass"
    mpvPath: "mpv",                      // full path if mpv is not on PATH
    ytdlpPath: "yt-dlp",                 // full path if yt-dlp is not on PATH
    bassPath: "bass.dll",                // full path to the 64-bit bass.dll
    bassAacPath: "bass_aac.dll",         // optional, needed for YouTube m4a with BASS
    tempDir: "C:\\Users\\Public",        // any writable folder, used by the BASS backend
    volume: 70
};

const PIPE = "\\\\.\\pipe\\latite-mpv";
const URL_FILE = CONFIG.tempDir + "\\latite_music_url.txt";
const fsLib = require("filesystem");

let kernel32 = null, shell32 = null, bass = null;
let bassInit = false, stream = 0, poll = null;

// filesystem.write needs a Uint8Array, not a string
function writeText(path, text) {
    const buf = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) buf[i] = text.charCodeAt(i) & 0xFF;
    fsLib.write(path, buf);
}

function say(msg) { clientMessage("\u00a7b[Music]\u00a7r " + msg); }

function loadMod(name) {
    if (!NativeModule.get("kernel32.dll"))
        throw new Error("NativeModule is blocked. Add \"Music-BASS\" to the Plugin Trust module in the ClickGUI.");
    let m = NativeModule.get(name);
    if (m) return m;
    if (!kernel32) kernel32 = NativeModule.get("kernel32.dll");
    kernel32.call("LoadLibraryW", "int64", name);
    return NativeModule.get(name.split("\\").pop());
}

function run(file, params) {
    if (!shell32) shell32 = loadMod("shell32.dll");
    const r = shell32.call("ShellExecuteW", "int64", 0, "open", file, params, 0, 0); // 0 = SW_HIDE
    if (r <= 32) throw new Error("could not start " + file + " (code " + r + ")");
}

function clean(s) { return s.replace(/["\r\n]/g, " ").trim(); }
function isUrl(s) { return /^https?:\/\//i.test(s); }

function pipeSend(cmd) { writeText(PIPE, JSON.stringify({ command: cmd }) + "\n"); }

// ---------- mpv ----------
function mpvStop() {
    try { pipeSend(["quit"]); }
    catch (e) { try { run("taskkill", "/IM mpv.exe /F"); } catch (e2) {} }
}

function mpvPlay(q) {
    mpvStop();
    let args = "--no-video --force-window=no --really-quiet --ytdl-format=bestaudio" +
        " --volume=" + CONFIG.volume + " --input-ipc-server=" + PIPE;
    if (CONFIG.ytdlpPath !== "yt-dlp") args += " --script-opts=ytdl_hook-ytdl_path=\"" + CONFIG.ytdlpPath + "\"";
    args += " \"" + (isUrl(q) ? q : "ytdl://ytsearch:" + q) + "\"";
    run(CONFIG.mpvPath, args);
    say("Playing: " + q);
}

// ---------- BASS ----------
function bassCall(fn, ret) {
    return bass.call.apply(bass, [fn, ret || "int32"].concat(Array.prototype.slice.call(arguments, 2)));
}

function bassSetup() {
    if (bassInit) return true;
    bass = loadMod(CONFIG.bassPath);
    if (!bass) { say("Could not load " + CONFIG.bassPath); return false; }
    // device -1 (default), 44100 Hz
    if (!bassCall("BASS_Init", "int32", 4294967295, 44100, 0, 0, 0) && bassCall("BASS_ErrorGetCode") !== 14) {
        say("BASS_Init failed, error " + bassCall("BASS_ErrorGetCode")); return false;
    }
    try { bassCall("BASS_PluginLoad", "int32", CONFIG.bassAacPath, 2147483648); } catch (e) {} // BASS_UNICODE
    bassCall("BASS_SetConfig", "int32", 5, CONFIG.volume * 100);                                // global stream volume
    bassInit = true;
    return true;
}

function bassStop() {
    if (poll) { clearInterval(poll); poll = null; }
    if (stream && bass) { bassCall("BASS_StreamFree", "int32", stream); }
    stream = 0;
}

function bassStart(url, title) {
    bassStop();
    stream = bassCall("BASS_StreamCreateURL", "int32", url, 0, 2147483648, 0, 0); // BASS_UNICODE
    if (!stream) { say("BASS could not open the stream, error " + bassCall("BASS_ErrorGetCode") + " (YouTube m4a needs bass_aac.dll)"); return; }
    bassCall("BASS_ChannelPlay", "int32", stream, 0);
    say("Playing: " + title);
}

function bassPlay(q) {
    if (!bassSetup()) return;
    if (isUrl(q) && !/youtube\.com|youtu\.be/i.test(q)) { bassStart(q, q); return; }
    try { writeText(URL_FILE, ""); } catch (e) {}
    const target = isUrl(q) ? q : "ytsearch1:" + q;
    run("cmd.exe", "/c \"\"" + CONFIG.ytdlpPath + "\" -f \"ba[ext=m4a]/ba\" --no-playlist --print \"%(title)s\" --print \"%(urls)s\" \"" +
        target + "\" > \"" + URL_FILE + "\" 2>&1\"");
    say("Searching...");
    let tries = 0;
    poll = setInterval(function () {
        tries++;
        let lines = [];
        try { lines = util.bufferToString(fsLib.read(URL_FILE)).split(/\r?\n/).filter(function (l) { return l.trim().length; }); } catch (e) {}
        const urlLine = lines.filter(function (l) { return isUrl(l.trim()); })[0];
        if (urlLine) {
            clearInterval(poll); poll = null;
            bassStart(urlLine.trim(), lines[0] !== urlLine ? lines[0] : q);
        } else if (tries > 50) {
            clearInterval(poll); poll = null;
            say("yt-dlp gave no stream. " + (lines.length ? lines[lines.length - 1] : "Is yt-dlp installed?"));
        }
    }, 500);
}

// ---------- commands ----------
function playerPause() {
    if (CONFIG.backend === "bass") {
        if (!stream) return say("Nothing playing");
        if (bassCall("BASS_ChannelIsActive", "int32", stream) === 1) bassCall("BASS_ChannelPause", "int32", stream);
        else bassCall("BASS_ChannelPlay", "int32", stream, 0);
    } else pipeSend(["cycle", "pause"]);
}

function setVolume(v) {
    CONFIG.volume = v;
    if (CONFIG.backend === "bass") { if (bassInit) bassCall("BASS_SetConfig", "int32", 5, v * 100); }
    else pipeSend(["set_property", "volume", v]);
}

function cmd(name, usage, desc, fn) {
    const c = new Command(name, usage, desc, []);
    c.on("execute", function (label, args, line) {
        try { fn(args); } catch (e) { say("\u00a7cError: " + e.message); }
        return true;
    });
    client.getCommandManager().registerCommand(c);
}

cmd("play", "<song name or link>", "Play music from YouTube", function (args) {
    const q = clean(args.join(" "));
    if (!q) return say("Usage: " + client.getCommandManager().getPrefix() + "play <song name or link>");
    if (CONFIG.backend === "bass") bassPlay(q); else mpvPlay(q);
});
cmd("stop", "", "Stop the music", function () { if (CONFIG.backend === "bass") bassStop(); else mpvStop(); say("Stopped"); });
cmd("pause", "", "Pause or resume the music", function () { playerPause(); });
cmd("volume", "<0-100>", "Set music volume", function (args) {
    const v = parseInt(args[0], 10);
    if (isNaN(v) || v < 0 || v > 100) return say("Usage: volume <0-100>");
    setVolume(v); say("Volume " + v);
});
cmd("musicbackend", "<mpv|bass>", "Switch between mpv and BASS", function (args) {
    const b = (args[0] || "").toLowerCase();
    if (b !== "mpv" && b !== "bass") return say("Current backend: " + CONFIG.backend + ". Use mpv or bass.");
    if (CONFIG.backend === "bass") bassStop(); else mpvStop();
    CONFIG.backend = b; say("Backend set to " + b);
});

client.on("unload-script", function (ev) {
    if (ev && ev.scriptName && ev.scriptName !== plugin.name) return;
    if (CONFIG.backend === "bass") bassStop(); else mpvStop();
});
