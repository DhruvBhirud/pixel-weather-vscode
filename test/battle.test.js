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

test("critical hits deal 1.5x; dodges favour the faster fighter; big moves wind up longer", () => {
    const att = B.fighterFor({ types: ["water"], stats: { hp: 60, atk: 80, def: 60, spd: 60 } });
    const def = B.fighterFor({ types: ["normal"], stats: { hp: 60, atk: 60, def: 60, spd: 60 } });
    const move = B.TYPE_MOVES.water[0];
    // rnd order: miss check, damage roll, crit check.
    const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
    const plain = B.damage(att, def, move, calm, seq(0.99, 0.99, 0.99));
    const crit = B.damage(att, def, move, calm, seq(0.99, 0.99, 0));
    assert.equal(plain.crit, false);
    assert.equal(crit.crit, true);
    assert.ok(Math.abs(crit.dmg / plain.dmg - 1.5) < 0.05);
    const slow = B.fighterFor({ types: ["normal"], stats: { hp: 60, atk: 60, def: 60, spd: 20 } });
    const fast = B.fighterFor({ types: ["normal"], stats: { hp: 60, atk: 60, def: 60, spd: 140 } });
    assert.ok(B.dodgeChance(slow, fast) > B.dodgeChance(fast, slow));
    assert.ok(B.dodgeChance(slow, fast) <= 0.18 && B.dodgeChance(fast, slow) >= 0.02);
    assert.ok(B.windUp({ power: 110 }) > B.windUp({ power: 40 }));
    assert.ok(B.windUp({ power: 40, super: true }) > B.windUp({ power: 110 }));
});

/** A headless fight: companions on a flat line, no DOM. */
function arena(respawn) {
    const companions = [
        { m: { name: "Claude", mascot: "claude" }, x: 30, dir: 1, lift: 0 },
        { m: { name: "pikachu", types: ["electric"], stats: { hp: 35, atk: 55, def: 45, spd: 90 } }, x: 70, dir: -1, lift: 0 },
    ];
    const said = [];
    const eng = B.createEngine({
        size: () => ({ W: 100, H: 40, PS: 3 }),
        center: (p) => ({ x: p.x, y: 30 }),
        top: () => 24,
        groundAt: () => 36,
        jump: () => {},
        say: (p, t) => said.push(t),
        name: (p) => p.m.name,
    });
    if (respawn != null) eng.configure({ respawn });
    return { eng, companions, said };
}

const run = (a, secs, step = 0.05) => { for (let t = 0; t < secs; t += step) a.eng.tick(step, a.companions, calm); };

test("a round plays intro, fight, slow-motion finish, victory, then a respawn countdown", () => {
    const a = arena(20);
    a.eng.tick(0.01, a.companions, calm);
    assert.equal(a.eng.phase(), "intro");
    assert.equal(a.eng.hud().banner, "ROUND 1");
    run(a, 1.6);
    assert.equal(a.eng.hud().banner, "FIGHT!");
    run(a, 1);
    assert.equal(a.eng.phase(), "fight");
    // Fight until someone is knocked out (bounded so a bug cannot hang the test).
    const seen = new Set();
    for (let i = 0; i < 4000 && !["victory", "respawn"].includes(a.eng.phase()); i++) {
        a.eng.tick(0.05, a.companions, calm);
        seen.add(a.eng.phase());
        if (a.eng.phase() === "finish") assert.ok(a.eng.speed() < 1, "slow motion or freeze in the finish");
    }
    assert.ok(seen.has("finish"), "went through the finishing blow");
    assert.equal(a.eng.phase(), "victory");
    assert.match(a.eng.hud().banner, /wins!$/);
    assert.equal(a.companions.filter((p) => p.bt.ko).length, 1);
    run(a, B.TIMING.victory + 0.1);
    assert.equal(a.eng.phase(), "respawn");
    assert.ok(a.eng.hud().countdown >= 19 && a.eng.hud().countdown <= 20);
    run(a, 5);
    assert.equal(a.eng.phase(), "respawn", "still waiting after 5 of 20 s");
    assert.ok(a.companions.some((p) => p.bt.ko), "the loser stays down while waiting");
});

test("skip starts the next round at once, everyone back at full HP", () => {
    const a = arena(600);
    run(a, 3);
    for (let i = 0; i < 4000 && a.eng.phase() !== "respawn"; i++) a.eng.tick(0.05, a.companions, calm);
    assert.equal(a.eng.phase(), "respawn");
    a.eng.skip();
    a.eng.tick(0.05, a.companions, calm);
    assert.equal(a.eng.phase(), "intro");
    assert.equal(a.eng.round(), 2);
    assert.equal(a.eng.hud().banner, "ROUND 2");
    for (const p of a.companions) {
        assert.equal(p.bt.ko, false);
        assert.equal(p.bt.hp, p.bt.max);
    }
    // Skip does nothing mid-fight.
    run(a, 3);
    assert.equal(a.eng.phase(), "fight");
    a.eng.skip();
    a.eng.tick(0.05, a.companions, calm);
    assert.equal(a.eng.phase(), "fight");
});

test("fewer than two companions ends the fight and clears it", () => {
    const a = arena();
    run(a, 3);
    assert.ok(a.companions[0].bt);
    assert.equal(a.eng.tick(0.05, [a.companions[0]], calm), false);
    assert.equal(a.companions[0].bt, null);
    assert.equal(a.eng.phase(), "intro");
});

test("fight HUD wording: English by default, English words in Devanagari for the other three", () => {
    assert.deepEqual(B.LANGS, ["english", "hindi", "marathi", "sanskrit"]);
    const keys = Object.keys(B.STRINGS.english);
    for (const lang of B.LANGS) {
        assert.deepEqual(Object.keys(B.STRINGS[lang]).sort(), keys.slice().sort(), `${lang} has every phrase`);
        if (lang === "english") continue;
        for (const k of keys) assert.match(B.STRINGS[lang][k], /[\u0900-\u097F]/, `${lang}.${k} is in Devanagari`);
    }
    assert.equal(B.phrase("english", "round", { n: 3 }), "ROUND 3");
    for (const lang of ["hindi", "marathi", "sanskrit"]) assert.equal(B.phrase(lang, "ko"), "के.ओ.!", "K.O. stays two letters");
    assert.equal(B.phrase("hindi", "round", { n: 12 }), "राउंड १२");
    assert.equal(B.phrase("hindi", "fight"), "फाइट!");
    assert.equal(B.phrase("marathi", "wins", { name: "Pikachu" }), "Pikachu विन्स!");
    assert.equal(B.phrase("marathi", "superEff"), "सुपर इफेक्टिव्ह!");
    assert.equal(B.phrase("sanskrit", "next", { n: 15 }), "नेक्स्ट् राउण्ड् इन् १५ सेकण्ड्स्");
    assert.equal(B.phrase("klingon", "fight"), "FIGHT!", "unknown language falls back to English");
    assert.equal(B.digits("english", -42), "-42");
    assert.equal(B.digits("marathi", 1907), "१९०७");
});

test("the engine speaks the configured language", () => {
    const a = arena(5);
    a.eng.configure({ lang: "marathi" });
    a.eng.reset(a.companions);
    a.eng.tick(0.01, a.companions, calm);
    assert.equal(a.eng.hud().banner, "राऊंड १");
    assert.equal(a.eng.hud().lang, "marathi");
    assert.equal(a.eng.text("skip"), "स्किप");
    run(a, 1.6);
    assert.equal(a.eng.hud().banner, "फाईट!");
    a.eng.configure({ lang: "nope" });
    assert.equal(a.eng.text("skip"), "Skip");
});
