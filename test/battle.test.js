// Unit tests for media/battle.js. Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../media/battle.js");
const G = require("../media/accessories.js");
const M = require("../media/mascots.js");

const FX = new Set(["ball", "bullet", "arrow", "arc", "stream", "leaves", "shards", "sparkles", "boomerang",
    "wave", "beam", "bolt", "quake", "slash", "punch", "smash", "lunge"]);
const calm = { rain: 0, snow: 0, thunder: 0, fog: 0, wind: 0, night: false };

test("every type has moves with a known look and its own type", () => {
    for (const [type, moves] of Object.entries(B.TYPE_MOVES)) {
        assert.ok(moves.length >= 1, type);
        for (const m of moves) {
            assert.equal(m.type, type);
            assert.ok(FX.has(m.fx), `${m.name} has a known fx`);
            assert.ok(m.power > 0);
        }
    }
});

test("every AI mascot can fight, and its weapon is drawable", () => {
    for (const { key } of M.list()) {
        const a = B.AGENTS[key];
        assert.ok(a, `${key} has a fighter`);
        assert.ok(a.label);
        if (a.weapon) assert.equal(G.ITEMS[a.weapon] && G.ITEMS[a.weapon].slot, "weapon", `${key}'s ${a.weapon}`);
        for (const m of a.moves) {
            assert.ok(B.TYPE_MOVES[m.type], `${m.name} has a real type`);
            assert.ok(FX.has(m.fx), `${m.name} has a known fx`);
        }
    }
});

test("fighterFor: mascots use their weapon, characters their types and stats", () => {
    const claude = B.fighterFor({ mascot: "claude" });
    assert.equal(claude.weapon, "sword");
    assert.equal(claude.moves[0].name, "Sword Slash");

    const zap = B.fighterFor({ id: 25, types: ["electric"], stats: { hp: 35, atk: 55, def: 45, spd: 90 } });
    assert.deepEqual(zap.types, ["electric"]);
    assert.ok(zap.moves.every((m) => m.type === "electric"));
    assert.equal(zap.stats.spd, 90);

    const dual = B.fighterFor({ id: 6, types: ["fire", "flying"] });
    assert.ok(dual.moves.some((m) => m.type === "flying"), "second type adds a move");

    const unknown = B.fighterFor({ id: 1 });
    assert.deepEqual(unknown.types, ["normal"]);
    assert.equal(unknown.stats.hp, 60);
    assert.deepEqual(B.fighterFor({ types: ["shadow"] }).types, ["normal"]);
});

test("type matchups", () => {
    assert.equal(B.effectiveness("water", ["fire"]), 2);
    assert.equal(B.effectiveness("fire", ["water"]), 0.5);
    assert.equal(B.effectiveness("electric", ["water", "flying"]), 4);
    assert.equal(B.effectiveness("electric", ["ground"]), 0.5, "no immunities, so fights end");
    assert.equal(B.effectiveness("normal", ["psychic"]), 1);
});

test("weather changes move power", () => {
    assert.equal(B.weatherBoost("water", { ...calm, rain: 0.6 }), 1.5);
    assert.equal(B.weatherBoost("fire", { ...calm, rain: 0.6 }), 0.5);
    assert.equal(B.weatherBoost("fire", { ...calm, hot: true }), 1.5);
    assert.equal(B.weatherBoost("fire", { ...calm, hot: true, night: true }), 1, "no sun at night");
    assert.equal(B.weatherBoost("ice", { ...calm, snow: 0.5 }), 1.5);
    assert.equal(B.weatherBoost("ghost", { ...calm, night: true }), 1.2);
    assert.equal(B.weatherBoost("normal", calm), 1);
    assert.ok(B.missChance({ ...calm, fog: 0.9 }) > B.missChance(calm));
});

test("damage: misses, scales with stats and matchups, never below 1", () => {
    const att = B.fighterFor({ types: ["water"], stats: { hp: 60, atk: 80, def: 60, spd: 60 } });
    const fire = B.fighterFor({ types: ["fire"], stats: { hp: 60, atk: 60, def: 60, spd: 60 } });
    const grass = B.fighterFor({ types: ["grass"], stats: { hp: 60, atk: 60, def: 60, spd: 60 } });
    const move = B.TYPE_MOVES.water[0];
    const hi = () => 0.99; // never misses, top roll
    assert.equal(B.damage(att, fire, move, calm, () => 0).miss, true);
    const strong = B.damage(att, fire, move, calm, hi);
    const weak = B.damage(att, grass, move, calm, hi);
    assert.equal(strong.eff, 2);
    assert.equal(weak.eff, 0.5);
    assert.ok(strong.dmg > weak.dmg * 3);
    const rainy = B.damage(att, fire, move, { ...calm, rain: 0.6 }, hi);
    assert.ok(rainy.dmg > strong.dmg, "rain boosts water");
    const tiny = B.damage(att, fire, { ...move, power: 1, type: "normal" }, calm, hi);
    assert.ok(tiny.dmg >= 1);
});

test("HP and attack speed come from stats", () => {
    assert.equal(B.maxHp({ hp: 35 }), 130);
    assert.ok(B.cooldown({ spd: 150 }) < B.cooldown({ spd: 30 }));
    assert.ok(B.cooldown({ spd: 999 }) >= 1.1);
    assert.ok(B.cooldown({ spd: 1 }) <= 3);
});
