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
        assert.ok(w <= 24 && h <= 24, `${key} stays small`);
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

test("toDataUrls is a no-op outside the browser", () => {
    assert.deepEqual(M.toDataUrls("claude", 3), []);
});
