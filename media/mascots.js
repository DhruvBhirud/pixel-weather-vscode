// Pixel Weather — built-in AI mascot pets.
// Original pixel-art characters inspired by AI assistants, drawn here as text grids
// so they ship with the extension and work offline. Each grid row is one pixel row;
// "." is transparent and every other character is a key into the palette. Sprites
// face left, like the other pet sprites (pets.js flips them when walking right).
// Shared by the extension host (names, validation) and the webview (rendering).
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.PW_MASCOTS = factory();
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    /**
     * label: shown in pickers and tooltips.
     * frames: one or two grids; with one grid the second frame is generated
     *   (a one-pixel bob), so walkers step and floaters hover.
     * float: true for characters that hover instead of walking on legs.
     */
    const MASCOTS = {
        claude: {
            label: "Claude",
            palette: { o: "#D97757", d: "#B5573A", k: "#1B1B1B" },
            frames: [
                [
                    "..oooooooooo..",
                    "..oooooooooo..",
                    "..ookooookoo..",
                    "..ookooookoo..",
                    "oooooooooooooo",
                    "oooooooooooooo",
                    "..oooooooooo..",
                    "..dddddddddd..",
                    "..o.o....o.o..",
                    "..o.o....o.o..",
                ],
                [
                    "..............",
                    "..oooooooooo..",
                    "..oooooooooo..",
                    "..ookooookoo..",
                    "..ookooookoo..",
                    "oooooooooooooo",
                    "oooooooooooooo",
                    "..dddddddddd..",
                    "...o.o..o.o...",
                    "...o.o..o.o...",
                ],
            ],
        },
        gemini: {
            label: "Gemini",
            float: true,
            palette: { b: "#4C8DF6", v: "#8E7CF0", p: "#C77DD8", k: "#1B1B2E", w: "#E8F0FF" },
            frames: [
                [
                    ".......b.......",
                    ".......b.......",
                    "......bbb......",
                    "......bwb......",
                    ".....bbbbb.....",
                    "....bbbbbbb....",
                    "..bbbkbbbkbbb..",
                    "bbbbbkbbbkbbbbb",
                    "..vvvvvvvvvvv..",
                    "....vvvvvvv....",
                    ".....vvvvv.....",
                    "......vvv......",
                    "......ppp......",
                    ".......p.......",
                    ".......p.......",
                ],
            ],
        },
        muse: {
            label: "Muse",
            float: true,
            palette: { c: "#1877F2", v: "#8B3DFF", p: "#E44FA6", f: "#EEF2FF", k: "#1B1B2E", y: "#FFE27A" },
            frames: [
                [
                    "......y......",
                    ".....yyy.....",
                    "......y......",
                    "....ccccc....",
                    "..cccccccvv..",
                    ".ccfffffffvv.",
                    ".cfffffffffv.",
                    "ccffkfffkffvv",
                    "ccffkfffkffvv",
                    "ccfffffffffvv",
                    "ppfffkkkfffvv",
                    ".pfffffffffv.",
                    ".ppfffffffvv.",
                    "..pppppppvv..",
                    "....ppppp....",
                ],
            ],
        },
        chatgpt: {
            label: "ChatGPT",
            palette: { g: "#10A37F", d: "#0B7A5F", w: "#F4FBF8", k: "#1B1B1B" },
            frames: [
                [
                    "....gggggg....",
                    "..gggggggggg..",
                    ".gggwwwwwwggg.",
                    ".ggwwwwwwwwgg.",
                    "ggwwkwwwwkwwgg",
                    "ggwwkwwwwkwwgg",
                    "ggwwwwkkwwwwgg",
                    ".ggwwwwwwwwgg.",
                    ".gggwwwwwwggg.",
                    "..gggggggggg..",
                    "...dddddddd...",
                    "...dd....dd...",
                ],
                [
                    "..............",
                    "....gggggg....",
                    "..gggggggggg..",
                    ".gggwwwwwwggg.",
                    ".ggwwwwwwwwgg.",
                    "ggwwkwwwwkwwgg",
                    "ggwwkwwwwkwwgg",
                    "ggwwwwkkwwwwgg",
                    ".ggwwwwwwwwgg.",
                    "..gggggggggg..",
                    "...dddddddd...",
                    "....dd..dd....",
                ],
            ],
        },
        copilot: {
            label: "Copilot",
            palette: { h: "#3D4450", g: "#CDD6E0", k: "#14161A", w: "#F0F3F6", p: "#8957E5" },
            frames: [
                [
                    "....hhhhhh....",
                    "..hhhhhhhhhh..",
                    ".hhhhhhhhhhhh.",
                    "hggggghhgggggh",
                    "hggkkghhgkkggh",
                    "hggkkghhgkkggh",
                    "hggggghhgggggh",
                    ".hhhhhhhhhhhh.",
                    ".hhhhhwwhhhhh.",
                    "..hhhhhhhhhh..",
                    "...pppppppp...",
                    "..pppppppppp..",
                    "...pp....pp...",
                ],
                [
                    "..............",
                    "....hhhhhh....",
                    "..hhhhhhhhhh..",
                    ".hhhhhhhhhhhh.",
                    "hggggghhgggggh",
                    "hggkkghhgkkggh",
                    "hggkkghhgkkggh",
                    "hggggghhgggggh",
                    ".hhhhhhhhhhhh.",
                    ".hhhhhwwhhhhh.",
                    "..pppppppppp..",
                    "...pppppppp...",
                    "....pp..pp....",
                ],
            ],
        },
        ollama: {
            label: "Ollama",
            palette: { w: "#F4F1EA", s: "#C9C1B2", k: "#1B1B1B" },
            frames: [
                [
                    "..w.w.........",
                    "..w.w.........",
                    ".wwwww........",
                    ".wkwww........",
                    "wwwwww........",
                    "kwwwww........",
                    "..wwww........",
                    "..wwww........",
                    "..wwwwwwwwww..",
                    "..wwwwwwwwwww.",
                    "..wwwwwwwwwww.",
                    "...wwwwwwwww..",
                    "...w.w...w.w..",
                    "...s.s...s.s..",
                ],
                [
                    "..............",
                    "..w.w.........",
                    "..w.w.........",
                    ".wwwww........",
                    ".wkwww........",
                    "wwwwww........",
                    "kwwwww........",
                    "..wwww........",
                    "..wwwwwwwwww..",
                    "..wwwwwwwwwww.",
                    "..wwwwwwwwwww.",
                    "...wwwwwwwww..",
                    "....w.w.w.w...",
                    "....s.s.s.s...",
                ],
            ],
        },
        deepseek: {
            label: "DeepSeek",
            float: true,
            palette: { b: "#4D6BFE", l: "#C3D0FF", k: "#141833", w: "#A8DCFF" },
            frames: [
                [
                    "...w.w..........",
                    "....w...........",
                    "....bbbbbbb.....",
                    "..bbbbbbbbbbb..b",
                    ".bkbbbbbbbbbbbbb",
                    "bbbbbbbbbbbbbb..",
                    "blllllllbbbbb..b",
                    ".lllllllbbbb....",
                    "...lllll........",
                ],
            ],
        },
        huggingface: {
            label: "Hugging Face",
            float: true,
            palette: { y: "#FFD21E", o: "#FF9D0B", k: "#2B2B2B" },
            frames: [
                [
                    "....yyyyyy....",
                    "..yyyyyyyyyy..",
                    ".yyyyyyyyyyyy.",
                    ".yyykyyyykyyy.",
                    "yyyyyyyyyyyyyy",
                    "yyykyyyyyykyyy",
                    "yyyykkkkkkyyyy",
                    "ooyyyyyyyyyyoo",
                    "oooyyyyyyyyooo",
                    ".ooyyyyyyyyoo.",
                    "...yyyyyyyy...",
                    ".....yyyy.....",
                ],
            ],
        },
        mistral: {
            label: "Le Chat",
            palette: { o: "#FF8205", r: "#FA500F", y: "#FFD800", k: "#1B1B1B", p: "#E10500" },
            frames: [
                [
                    "o..o..........",
                    "oooo.........r",
                    "okoo........r.",
                    "oooo.......r..",
                    "poooooooooor..",
                    ".oyyyyroroo...",
                    ".ooooooooooo..",
                    ".o.o....o.o...",
                    ".r.r....r.r...",
                ],
                [
                    "..............",
                    "o..o.........r",
                    "oooo........r.",
                    "okoo.......r..",
                    "poooooooooor..",
                    ".oyyyyroroo...",
                    ".ooooooooooo..",
                    "..o.o..o.o....",
                    "..r.r..r.r....",
                ],
            ],
        },
        grok: {
            label: "Grok",
            float: true,
            palette: { g: "#9AA0A6", k: "#111111", w: "#F2F2F2", e: "#7FD4FF" },
            frames: [
                [
                    "...ggggg...",
                    ".ggkkkkkgg.",
                    ".gkkkkkkwg.",
                    "gkkkkkkwkkg",
                    "gkekkkwkekg",
                    "gkkkkwkkkkg",
                    "gkkkwkkkkkg",
                    ".gkwkkkkkg.",
                    ".gwkkkkkgg.",
                    "...ggggg...",
                ],
            ],
        },
        clippy: {
            label: "Clippy",
            palette: { g: "#B4BCC4", k: "#1B1B1B", w: "#FFFFFF" },
            frames: [
                [
                    "..ggggg..",
                    ".g.....g.",
                    "kkk...kkk",
                    "wkw...wkw",
                    "www...www",
                    ".g.ggg.g.",
                    ".g.g.g.g.",
                    ".g.g.g.g.",
                    ".g.g.g.g.",
                    ".g.g.g.g.",
                    ".g.g.g.g.",
                    ".g.g.g.g.",
                    ".g.g.g.g.",
                    ".g..g..g.",
                    "..g...g..",
                    "...ggg...",
                ],
            ],
        },
        perplexity: {
            label: "Perplexity",
            float: true,
            palette: { t: "#20808D", k: "#0F2A30" },
            frames: [
                [
                    ".t...t...t.",
                    "..t..t..t..",
                    "..ttttttt..",
                    "tttktttkttt",
                    "..ttttttt..",
                    "..ttkkktt..",
                    "..ttttttt..",
                    "..t..t..t..",
                    ".t...t...t.",
                ],
            ],
        },
    };

    // Other spellings people type, after normalising (lower case, spaces -> "-").
    const ALIASES = {
        "claude-code": "claude",
        clawd: "claude",
        anthropic: "claude",
        bard: "gemini",
        "google-gemini": "gemini",
        "muse-spark": "muse",
        "meta-ai": "muse",
        meta: "muse",
        openai: "chatgpt",
        gpt: "chatgpt",
        "chat-gpt": "chatgpt",
        "github-copilot": "copilot",
        llama: "ollama",
        whale: "deepseek",
        "hugging-face": "huggingface",
        hf: "huggingface",
        "le-chat": "mistral",
        lechat: "mistral",
        xai: "grok",
        clippit: "clippy",
        pplx: "perplexity",
    };

    /** The mascot key for what a user typed, or "" when it is not a built-in mascot. */
    function resolve(input) {
        const s = String(input == null ? "" : input)
            .trim()
            .toLowerCase()
            .replace(/^ai:/, "")
            .replace(/[\s_.]+/g, "-");
        const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
        if (own(MASCOTS, s)) return s;
        return own(ALIASES, s) ? ALIASES[s] : "";
    }

    function list() {
        return Object.keys(MASCOTS).map((key) => ({ key, label: MASCOTS[key].label }));
    }

    /** Both animation frames as grids of equal size (the second one generated if missing). */
    function frames(key) {
        const m = MASCOTS[key];
        if (!m) return [];
        if (m.frames.length > 1) return m.frames;
        const a = m.frames[0];
        const blank = ".".repeat(a[0].length);
        // Floaters hover one pixel up and sink back; single-grid walkers bob.
        return [a.slice(1).concat([blank]), a];
    }

    /** Render each frame to a PNG data URL, `px` screen pixels per art pixel (browser only). */
    function toDataUrls(key, px) {
        const m = MASCOTS[key];
        if (!m || typeof document === "undefined") return [];
        return frames(key).map((grid) => {
            const c = document.createElement("canvas");
            c.width = grid[0].length * px;
            c.height = grid.length * px;
            const g = c.getContext("2d");
            grid.forEach((row, y) => {
                for (let x = 0; x < row.length; x++) {
                    const col = m.palette[row[x]];
                    if (!col) continue;
                    g.fillStyle = col;
                    g.fillRect(x * px, y * px, px, px);
                }
            });
            return c.toDataURL("image/png");
        });
    }

    return { MASCOTS, ALIASES, resolve, list, frames, toDataUrls };
});
