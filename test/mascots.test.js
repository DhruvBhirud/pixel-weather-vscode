// Unit tests for media/mascots.js. Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../media/mascots.js");

test("every mascot grid is rectangular and uses only its palette", () => {
    for (const { key } of M.list()) {
        const { palette } = M.MASCOTS[key];
        const frames = M.frames(key);
        assert.equal(frames.length, 2, `${key} has two frames`);
        const w = frames[0][0].length;
        const h = frames[0].length;
        for (const grid of frames) {
            assert.equal(grid.length, h, `${key} frames share a height`);
            for (const row of grid) {
                assert.equal(row.length, w, `${key} rows share a width`);
                for (const ch of row) assert.ok(ch === "." || palette[ch], `${key} uses unknown colour "${ch}"`);
            }
        }
        const isDetailed = M.groupOf(key) === "demonslayer" || M.groupOf(key) === "onepiece";
        const maxW = isDetailed ? 32 : 24;
        const maxH = isDetailed ? 36 : 24;
        assert.ok(w <= maxW && h <= maxH, `${key} stays small (${w}x${h})`);
    }
});

test("resolve accepts names, labels and aliases, and rejects others", () => {
    assert.equal(M.resolve("claude"), "claude");
    assert.equal(M.resolve(" Claude "), "claude");
    assert.equal(M.resolve("Claude Code"), "claude");
    assert.equal(M.resolve("Hugging Face"), "huggingface");
    assert.equal(M.resolve("Le Chat"), "mistral");
    assert.equal(M.resolve("muse spark"), "muse");
    assert.equal(M.resolve("ai:gemini"), "gemini");
    assert.equal(M.resolve("25"), "");
    assert.equal(M.resolve("pikachu"), "");
    assert.equal(M.resolve("constructor"), "");
    assert.equal(M.resolve(null), "");
});

test("every alias points at a real mascot", () => {
    for (const [alias, key] of Object.entries(M.ALIASES)) assert.ok(M.MASCOTS[key], alias);
});

test("packs mirror the Add a Companion menu and own every mascot", () => {
    const packs = M.packs();
    assert.deepEqual(packs.map((p) => p.group), ["ai", "demonslayer", "onepiece", "meme"]);
    assert.deepEqual(M.packs("anime").map((p) => p.label), ["Demon Slayer", "One Piece"]);
    for (const p of packs) {
        assert.ok(["ai", "meme", "anime"].includes(p.category), `${p.group} category`);
        assert.ok(p.label && p.item && p.detail, `${p.group} has menu text`);
        assert.equal(p.count, M.list(p.group).length, `${p.group} count`);
        if (p.category !== "anime") assert.ok(p.icon, `${p.group} has a menu icon`);
    }
    assert.equal(packs.reduce((n, p) => n + p.count, 0), M.list().length);
    assert.equal(M.describe("claude"), "AI agent");
    assert.equal(M.describe("bananacat"), "Meme");
    assert.equal(M.describe("luffy"), "Anime › One Piece");
    assert.equal(M.describe("tanjiro"), "Anime › Demon Slayer");
    assert.equal(M.describe("nope"), "");
});

test("each pack's fighters are its own mascots, and every mascot can fight", () => {
    assert.deepEqual(Object.keys(M.FIGHTERS).sort(), Object.keys(M.MASCOTS).sort());
    assert.equal(M.act("constructor"), null);
    assert.equal(M.act("nope"), null);
});

test("meme moves run through their pack's act hooks", () => {
    const jumps = [];
    const api = { jump: (p, power) => jumps.push(power) };
    const companion = { lift: 0, dir: 1, shiver: 0 };
    M.act("pop").start(companion, api);
    M.act("cry").start(companion, api);
    assert.deepEqual(jumps, [90]);
    assert.equal(companion.shiver, 2.2);
    const a = { t: 0, life: 1.6, flipT: 0 };
    M.act("sideeye").tick(companion, a, 0.1, api);
    assert.equal(companion.dir, -1);
    assert.ok(Math.abs(M.act("spin").pose({ t: 0.2, life: 1.5 }).sx) >= 0.12);
    assert.equal(M.act("cry").rate({ rain: 0.5 }), 0.2);
    assert.equal(M.act("cry").rate({ rain: 0 }), 0.07);
});

test("toDataUrls is a no-op outside the browser", () => {
    assert.deepEqual(M.toDataUrls("claude", 3), []);
});

test("memes are their own group, each with a move and lines to say", () => {
    const memes = M.list("meme");
    const ai = M.list("ai");
    const ds = M.list("demonslayer");
    const op = M.list("onepiece");
    assert.ok(memes.length >= 10, "ten or more memes");
    assert.ok(ai.length >= 12, "the AI agents are still there");
    assert.ok(ds.length >= 6, "Demon Slayer characters are present");
    assert.ok(op.length >= 10, "One Piece characters are present");
    assert.equal(memes.length + ai.length + ds.length + op.length, M.list().length, "every mascot is in one group");
    assert.ok(!ai.some((m) => m.key === "bananacat"), "AI list has no memes");
    assert.ok(!ai.some((m) => m.key === "tanjiro"), "AI list has no Demon Slayer");
    assert.ok(!ai.some((m) => m.key === "luffy"), "AI list has no One Piece");
    for (const { key } of memes) {
        const { meme } = M.MASCOTS[key];
        const act = meme && M.act(meme.act);
        assert.ok(act && act.life > 0, `${key} has a known move`);
        assert.ok(meme.quips.length > 0, `${key} has lines`);
        if (meme.rain) assert.ok(meme.rain.length > 0, `${key} rain lines`);
        assert.equal(M.groupOf(key), "meme");
    }
    assert.equal(M.groupOf("claude"), "ai");
});

test("meme names and nicknames resolve", () => {
    assert.equal(M.resolve("Banana Cat"), "bananacat");
    assert.equal(M.resolve("huh"), "huhcat");
    assert.equal(M.resolve("Maxwell"), "spincat");
    assert.equal(M.resolve("chipi chipi"), "chipicat");
    assert.equal(M.resolve("Big Floppa"), "floppa");
    assert.equal(M.resolve("pedro"), "raccoon");
    assert.equal(M.resolve("Moo Deng"), "hippo");
    assert.equal(M.resolve("doge"), "shiba");
    assert.equal(M.resolve("capy"), "capybara");
});
