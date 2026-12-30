// Unit tests for media/accessories.js. Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../media/accessories.js");

const calm = { tempC: 15, wind: 5, rain: 0, snow: 0, thunder: 0, hail: 0, fog: 0, night: false, light: 1 };
const wear = (env, companion = {}) => G.choose({ ...calm, ...env }, { coldAt: 3, ...companion });

test("item grids are rectangular and use known colours", () => {
    const pal = G.paletteFor(0);
    const grids = Object.entries(G.ITEMS).map(([k, v]) => [k, v.grid]);
    grids.push(["scarf", G.scarfGrid(9)], ["raincoat", G.raincoatGrid(12, 6)]);
    for (const [name, grid] of grids) {
        const w = grid[0].length;
        for (const row of grid) {
            assert.equal(row.length, w, `${name} rows share a width`);
            for (const ch of row) assert.ok(ch === "." || pal[ch], `${name} uses unknown colour "${ch}"`);
        }
    }
});

test("generated scarf and raincoat fit the size asked for, within limits", () => {
    assert.equal(G.scarfGrid(9)[0].length, 9);
    assert.equal(G.scarfGrid(1)[0].length, 4);
    assert.equal(G.scarfGrid(99)[0].length, 20);
    const coat = G.raincoatGrid(12, 6);
    assert.equal(coat.length, 6);
    assert.equal(coat[0].length, 12);
});

test("a calm mild day needs nothing", () => {
    assert.deepEqual(wear({}), { head: null, hand: null, side: null, neck: false, body: false });
});

test("rain: umbrella when calm, flipped in gusts, raincoat in storms", () => {
    assert.equal(wear({ rain: 0.4 }).hand, "umbrella");
    assert.equal(wear({ rain: 0.4, wind: -35 }).hand, "umbrellaFlipped");
    assert.equal(wear({ rain: 0.65 }).hand, "umbrella", "moderate rain is not a storm");
    const storm = wear({ rain: 0.9, thunder: 1 });
    assert.equal(storm.head, "rainHat");
    assert.equal(storm.body, true);
    assert.equal(storm.hand, null);
    assert.equal(wear({ rain: 0.9 }, { float: true }).body, false, "floaters skip the raincoat");
});

test("hail means a hard hat", () => {
    assert.equal(wear({ hail: 0.8, rain: 0.35 }).head, "hardHat");
});

test("cold and snow: beanie and scarf; alpine feels cold sooner", () => {
    const w = wear({ tempC: -2, snow: 0.5 });
    assert.equal(w.head, "beanie");
    assert.equal(w.neck, true);
    assert.equal(wear({ tempC: 6 }).head, null);
    assert.equal(wear({ tempC: 6 }, { coldAt: 8 }).head, "beanie");
});

test("hot or high UV by day: sun hat; desert warmth is enough", () => {
    assert.equal(wear({ hot: true, tempC: 33 }).head, "sunHat");
    assert.equal(wear({ uv: 8 }).head, "sunHat");
    assert.equal(wear({ biome: "desert", tempC: 26 }).head, "sunHat");
    assert.equal(wear({ biome: "savanna", tempC: 26 }).head, "sunHat");
    assert.equal(wear({ hot: true, tempC: 33, night: true }).head, null);
});

test("dark or foggy: a lantern, unless the paw holds an umbrella", () => {
    assert.equal(wear({ night: true }).side, "lantern");
    assert.equal(wear({ fog: 0.9 }).side, "lantern");
    assert.equal(wear({ night: true, rain: 0.4 }).side, null);
});

test("sleeping companions wear a nightcap", () => {
    assert.equal(wear({ night: true }, { sleeping: true }).head, "nightcap");
    assert.equal(wear({ night: true }, { sleeping: true }).side, null);
});

test("render is a no-op outside the browser", () => {
    assert.equal(G.render("beanie", 0, 3), null);
});
