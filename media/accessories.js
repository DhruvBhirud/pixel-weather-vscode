// Pixel Weather — companion accessories.
// Small pixel-art items the companions wear for the weather: hats, an umbrella, a raincoat,
// a scarf and a lantern. Grids work like the mascot sprites ("." is transparent, other
// characters are palette keys); "c" and "d" are the companion's own colour and its shade, so
// every companion gets its own umbrella, beanie and scarf. Shared with the node tests.
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.PW_GEAR = factory();
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    // Per-companion colours: [main, shade].
    const COLORS = [
        ["#E0453A", "#A82C24"],
        ["#3A7BE0", "#2556A8"],
        ["#3FAE5A", "#2B7D3F"],
        ["#9B59D0", "#6C3A96"],
        ["#F08A24", "#B5621A"],
        ["#E0508F", "#A83466"],
    ];

    const BASE = {
        k: "#3B2A1E", // wood / handle
        w: "#F4F4F4", // white trim
        y: "#F7C531", // raincoat yellow
        o: "#C9961C", // raincoat shade
        s: "#E8C77A", // straw
        t: "#B8944E", // straw shade
        h: "#F2B705", // hard hat
        g: "#FFE9A8", // lantern glow
        m: "#5A5F66", // metal
        b: "#DDE4EA", // blade
        e: "#D4A93A", // sword guard
        z: "#9EF0FF", // laser glow
        r: "#E0453A", // red (blaster muzzle, boxing gloves)
    };

    /**
     * slot: where it goes. head = on top of the head, hand = held up above it,
     *   side = held at the front, neck and body are generated to fit the companion.
     * weapon items (fight mode) point left, like the sprites, and `origin` is the grip:
     *   the CSS transform-origin they swing around.
     */
    const ITEMS = {
        umbrella: {
            slot: "hand",
            grid: [
                "....cdc....",
                "..ccdddcc..",
                ".cccdddccc.",
                "ccccdddcccc",
                "cc.c.d.c.cc",
                ".....k.....",
                ".....k.....",
                ".....k.....",
                "...k.k.....",
                "....k......",
            ],
        },
        // Blown inside out by a strong gust.
        umbrellaFlipped: {
            slot: "hand",
            grid: [
                "c.........c",
                "cc.......cc",
                ".cc.....cc.",
                "..ccdddcc..",
                "....ddd....",
                ".....k.....",
                ".....k.....",
                ".....k.....",
                "...k.k.....",
                "....k......",
            ],
        },
        rainHat: {
            slot: "head",
            grid: [
                "...yyy...",
                ".yyyyyyy.",
                "ooooooooo",
            ],
        },
        beanie: {
            slot: "head",
            grid: [
                "...w...",
                "..ccc..",
                ".ccccc.",
                "ccccccc",
                "wdwdwdw",
            ],
        },
        sunHat: {
            slot: "head",
            grid: [
                "....sss....",
                "...sssss...",
                "...ccccc...",
                "sssssssssss",
                ".ttttttttt.",
            ],
        },
        hardHat: {
            slot: "head",
            grid: [
                "..hhhh..",
                ".hhwhhh.",
                ".hhhhhh.",
                "hhhhhhhh",
            ],
        },
        nightcap: {
            slot: "head",
            grid: [
                ".....ccw",
                "....cc..",
                "...ccc..",
                "..cccc..",
                ".ccccc..",
                "wwwwwww.",
            ],
        },
        lantern: {
            slot: "side",
            grid: [
                ".m.",
                "mmm",
                "kgk",
                "ggg",
                "kgk",
                "mmm",
            ],
        },
        sword: {
            slot: "weapon",
            origin: "85% 50%",
            grid: [
                ".......e...",
                "wbbbbbbekkk",
                ".......e...",
            ],
        },
        raygun: {
            slot: "weapon",
            origin: "75% 60%",
            grid: [
                "..cccc..",
                "zccccccc",
                "....cmm.",
                ".....mm.",
            ],
        },
        blaster: {
            slot: "weapon",
            origin: "75% 60%",
            grid: [
                ".mmmmmm..",
                "rmmmmmmmm",
                ".....mkk.",
                "......kk.",
            ],
        },
        wand: {
            slot: "weapon",
            origin: "50% 100%",
            grid: [
                ".y.",
                "yyy",
                ".y.",
                ".k.",
                ".k.",
                ".k.",
                ".k.",
            ],
        },
        hammer: {
            slot: "weapon",
            origin: "50% 100%",
            grid: [
                "mmmmm",
                "mmmmm",
                "..k..",
                "..k..",
                "..k..",
                "..k..",
            ],
        },
        gloves: {
            slot: "weapon",
            origin: "100% 50%",
            grid: [
                ".rrr",
                "rrrr",
                ".rrw",
            ],
        },
        bow: {
            slot: "weapon",
            origin: "100% 50%",
            grid: [
                ".kw",
                "k.w",
                "k.w",
                "k.w",
                "k.w",
                "k.w",
                ".kw",
            ],
        },
    };

    /** A scarf `w` pixels wide, with its tail hanging on the back (right-hand) side. */
    function scarfGrid(w) {
        w = Math.max(4, Math.min(20, Math.round(w)));
        const band1 = "c".repeat(w);
        const band2 = Array.from({ length: w }, (_, i) => (i % 3 === 2 ? "d" : "c")).join("");
        const tail = (s) => ".".repeat(w - 2) + s;
        return [band1, band2, tail("cd"), tail("cc"), tail("dw")];
    }

    /** A yellow raincoat for a body `w` pixels wide and `h` tall, flaring at the hem. */
    function raincoatGrid(w, h) {
        w = Math.max(5, Math.min(24, Math.round(w)));
        h = Math.max(3, Math.min(16, Math.round(h)));
        const rows = [];
        for (let y = 0; y < h; y++) {
            const t = h === 1 ? 1 : y / (h - 1);
            const rw = Math.max(3, Math.round(w * (0.6 + 0.4 * t)));
            const pad = Math.floor((w - rw) / 2);
            let row = "";
            for (let x = 0; x < w; x++) {
                const i = x - pad;
                if (i < 0 || i >= rw) row += ".";
                else if (i === 0 || i === rw - 1 || y === h - 1) row += "o";
                else if (i === Math.floor(rw / 2) && y % 2 === 1) row += "o"; // buttons
                else row += "y";
            }
            rows.push(row);
        }
        return rows;
    }

    function gridFor(name, opts) {
        if (name === "scarf") return scarfGrid(opts.w);
        if (name === "raincoat") return raincoatGrid(opts.w, opts.h);
        return ITEMS[name] ? ITEMS[name].grid : null;
    }

    function paletteFor(colorIndex) {
        const [c, d] = COLORS[((colorIndex % COLORS.length) + COLORS.length) % COLORS.length];
        return { ...BASE, c, d };
    }

    const cache = new Map();

    /**
     * A data URL for an item, `px` screen pixels per art pixel (browser only).
     * Returns { src, w, h } in art pixels, or null.
     */
    function render(name, colorIndex, px, opts = {}) {
        const grid = gridFor(name, opts);
        if (!grid || typeof document === "undefined") return null;
        const key = [name, colorIndex, px, grid.length, grid[0].length].join("|");
        if (cache.has(key)) return cache.get(key);
        const pal = paletteFor(colorIndex);
        const c = document.createElement("canvas");
        c.width = grid[0].length * px;
        c.height = grid.length * px;
        const g = c.getContext("2d");
        grid.forEach((row, y) => {
            for (let x = 0; x < row.length; x++) {
                const col = pal[row[x]];
                if (!col) continue;
                g.fillStyle = col;
                g.fillRect(x * px, y * px, px, px);
            }
        });
        const out = { src: c.toDataURL("image/png"), w: grid[0].length, h: grid.length };
        cache.set(key, out);
        return out;
    }

    /**
     * What a companion wears now. `env` is the scene's weather; `companion` carries the companion's state
     * (sleeping, floating, the biome's cold threshold). Returns item names by slot.
     * Kept free of the DOM so it can be unit-tested.
     */
    function choose(env, companion) {
        const out = { head: null, hand: null, side: null, neck: false, body: false };
        const temp = env.tempC == null ? 12 : env.tempC;
        const cold = temp <= (companion.coldAt == null ? 3 : companion.coldAt) || env.snow > 0.3;
        const wind = Math.abs(env.wind || 0);
        const wet = Math.max(env.rain || 0, (env.drizzle || 0) * 0.4);
        const stormy = (env.thunder || 0) > 0.3 || wet > 0.8;

        if (companion.sleeping) {
            out.head = "nightcap";
            out.neck = cold;
            return out;
        }
        if ((env.hail || 0) > 0.2) {
            out.head = "hardHat";
        } else if (wet > 0.12) {
            if (stormy || wind > 42) {
                // Too wild for an umbrella: raincoat and sou'wester.
                out.head = "rainHat";
                out.body = !companion.float;
            } else {
                out.hand = wind > 30 ? "umbrellaFlipped" : "umbrella";
            }
        } else if ((env.snow || 0) > 0.05 && wind < 30) {
            out.hand = env.snow > 0.6 ? "umbrella" : null;
        }
        if (!out.head && cold) out.head = "beanie";
        out.neck = cold;
        const sunny = !env.night && wet < 0.05 && (env.snow || 0) < 0.05 && (env.fog || 0) < 0.4;
        if (!out.head && sunny && (env.hot || (env.uv != null && env.uv >= 6) || (env.biome === "desert" || env.biome === "savanna") && temp > 24)) {
            out.head = "sunHat";
        }
        const dark = env.night || (env.light != null && env.light < 0.45);
        if (!out.hand && (dark || (env.fog || 0) > 0.5)) out.side = "lantern";
        return out;
    }

    return { ITEMS, COLORS, choose, render, scarfGrid, raincoatGrid, paletteFor };
});
