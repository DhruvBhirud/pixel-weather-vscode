// Pixel Weather — built-in mascot companions: the registry.
// The characters live in packs under media/mascots/, one file per category, laid out
// like the Add a Companion menu: ai.js, memes.js and anime/<series>.js. This file merges
// them and owns the grid format and the lookup helpers. Pokémon are not here: their
// sprites load from GitHub (companions.js).
// Shared by the extension host (names, validation) and the webview (rendering).
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        // Same order as the webview's script tags; it is the order the menus list them.
        module.exports = factory([
            require("./mascots/ai.js"),
            require("./mascots/anime/demonslayer.js"),
            require("./mascots/anime/onepiece.js"),
            require("./mascots/memes.js"),
        ]);
    } else root.PW_MASCOTS = factory(root.PW_MASCOT_PACKS || []);
})(typeof self !== "undefined" ? self : this, function (PACKS) {
    "use strict";

    /**
     * A pack: { group, category, label, item, icon?, detail, mascots, aliases }.
     *   group: the id stored with each companion ("ai", "meme", "demonslayer", ...).
     *   category: the Add a Companion entry it sits under ("ai", "meme" or "anime"); anime
     *     packs are the series listed under Anime.
     *   label / detail: menu text. item: how one companion is described ("Anime › One Piece").
     *   fighters: per mascot, how it fights in fight mode (read by battle.js).
     *   acts: optional signature moves by name (memes.js), run by companions.js.
     * A mascot in a pack:
     *   label: shown in pickers and tooltips.
     *   frames: one or two grids; with one grid the second frame is generated
     *     (a one-pixel bob), so walkers step and floaters hover. Each grid row is one
     *     pixel row; "." is transparent and every other character is a key into the
     *     palette. Sprites face left (companions.js flips them when walking right).
     *   float: true for characters that hover instead of walking on legs.
     *   halo: true for dark characters; a soft light edge keeps them visible against
     *     dark ground, buildings and night skies.
     *   meme: (memes) the signature act and lines; see memes.js.
     */
    const MASCOTS = {};
    const ALIASES = {};
    const GROUPS = {};
    const FIGHTERS = {};
    const ACTS = {};
    for (const pack of PACKS) {
        GROUPS[pack.group] = pack;
        for (const [key, m] of Object.entries(pack.mascots)) {
            // A key in two packs would make one of them unreachable.
            if (MASCOTS[key]) throw new Error(`mascot "${key}" is in two packs`);
            MASCOTS[key] = Object.assign({}, m, { group: pack.group });
        }
        Object.assign(ALIASES, pack.aliases);
        Object.assign(FIGHTERS, pack.fighters);
        Object.assign(ACTS, pack.acts);
    }

    /** A signature move by name ("spin", "cry", ...), or null. */
    function act(kind) {
        return Object.prototype.hasOwnProperty.call(ACTS, kind) ? ACTS[kind] : null;
    }

    /** Pack metadata (no characters), in menu order; only one category when given. */
    function packs(category) {
        return PACKS.filter((p) => !category || p.category === category).map((p) => ({
            group: p.group,
            category: p.category,
            label: p.label,
            item: p.item,
            icon: p.icon || "",
            detail: p.detail,
            count: Object.keys(p.mascots).length,
        }));
    }

    /** How one mascot is described in menus, e.g. "AI agent" or "Anime › One Piece". */
    function describe(key) {
        return MASCOTS[key] ? GROUPS[groupOf(key)].item : "";
    }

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

    function groupOf(key) {
        return (MASCOTS[key] && MASCOTS[key].group) || "ai";
    }

    /** Every mascot, or only one group ("ai", "meme", "demonslayer", ...). */
    function list(group) {
        return Object.keys(MASCOTS)
            .filter((key) => !group || groupOf(key) === group)
            .map((key) => ({ key, label: MASCOTS[key].label, group: groupOf(key) }));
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
        // The halo needs one spare pixel at the sides and top; none at the bottom, so
        // the feet still touch the ground.
        const pad = m.halo ? 1 : 0;
        return frames(key).map((grid) => {
            const w = grid[0].length;
            const h = grid.length;
            const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < w && grid[y][x] !== ".";
            const c = document.createElement("canvas");
            c.width = (w + pad * 2) * px;
            c.height = (h + pad) * px;
            const g = c.getContext("2d");
            if (pad) {
                g.fillStyle = "rgba(255, 255, 255, 0.55)";
                for (let y = -1; y < h; y++) {
                    for (let x = -1; x <= w; x++) {
                        if (solid(x, y)) continue;
                        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
                            g.fillRect((x + pad) * px, (y + pad) * px, px, px);
                        }
                    }
                }
            }
            grid.forEach((row, y) => {
                for (let x = 0; x < row.length; x++) {
                    const col = m.palette[row[x]];
                    if (!col) continue;
                    g.fillStyle = col;
                    g.fillRect((x + pad) * px, (y + pad) * px, px, px);
                }
            });
            return c.toDataURL("image/png");
        });
    }

    return { MASCOTS, ALIASES, FIGHTERS, resolve, list, groupOf, packs, describe, act, frames, toDataUrls };
});
