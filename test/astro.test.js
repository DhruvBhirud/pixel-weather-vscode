// Unit tests for media/astro.js. Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../media/astro.js");

const HOUR = 3600000;

test("moon illumination at known new and full moons (January 2024)", () => {
    const newMoon = Date.UTC(2024, 0, 11, 11, 57);
    const fullMoon = Date.UTC(2024, 0, 25, 17, 54);
    const n = A.moonIllumination(newMoon);
    const f = A.moonIllumination(fullMoon);
    assert.ok(n.fraction < 0.02, `new moon fraction ${n.fraction}`);
    assert.ok(f.fraction > 0.98, `full moon fraction ${f.fraction}`);
    assert.ok(Math.abs(f.phase - 0.5) < 0.03, `full moon phase ${f.phase}`);
    assert.ok(n.phase < 0.03 || n.phase > 0.97, `new moon phase ${n.phase}`);
    assert.equal(A.phaseName(f.phase), "Full moon");
});

test("phase grows through the month", () => {
    const start = Date.UTC(2024, 0, 12, 0, 0); // just after new moon
    const firstQuarter = A.moonIllumination(start + 6 * 24 * HOUR).phase;
    const lastQuarter = A.moonIllumination(start + 21 * 24 * HOUR).phase;
    assert.ok(firstQuarter > 0.15 && firstQuarter < 0.35, `first quarter ${firstQuarter}`);
    assert.ok(lastQuarter > 0.65 && lastQuarter < 0.85, `last quarter ${lastQuarter}`);
});

test("moon position is a sane altitude/azimuth", () => {
    for (let h = 0; h < 48; h += 3) {
        const p = A.moonPosition(Date.UTC(2026, 11, 22) + h * HOUR, 18.52, 73.85);
        assert.ok(Math.abs(p.altitude) <= Math.PI / 2 + 0.01);
        assert.ok(Math.abs(p.azimuth) <= Math.PI + 1e-9);
        assert.ok(p.distance > 356000 && p.distance < 407000, `distance ${p.distance}`);
    }
});

test("moonTimes: the moon is above the horizon between rise and set", () => {
    const lat = 48.85, lon = 2.35;
    const dayStart = Date.UTC(2026, 11, 21, 23, 0); // local midnight in Paris (UTC+1)
    const t = A.moonTimes(dayStart, lat, lon);
    assert.ok(t.rise || t.set, "at least one crossing in mid-latitudes");
    for (const k of ["rise", "set"]) {
        if (!t[k]) continue;
        assert.ok(t[k] >= dayStart && t[k] <= dayStart + 24 * HOUR, `${k} within the day`);
        const alt = A.moonPosition(t[k], lat, lon).altitude;
        assert.ok(Math.abs(alt) < 0.02, `${k} altitude ~0 (got ${alt})`);
    }
    if (t.rise && t.set && t.rise < t.set) {
        assert.ok(A.moonPosition((t.rise + t.set) / 2, lat, lon).altitude > 0, "up in between");
    }
});

test("moonTimes reports polar always-up/down days", () => {
    // Over a month at 80°N there are days with no crossing.
    let polar = 0;
    for (let d = 0; d < 30; d++) {
        const t = A.moonTimes(Date.UTC(2026, 0, 1) + d * 24 * HOUR, 80, 15);
        if (t.alwaysUp || t.alwaysDown) polar++;
    }
    assert.ok(polar > 0);
});

test("meteorShower detects peak annual showers and returns null off-peak", () => {
    const perseids = A.meteorShower(new Date(Date.UTC(2026, 7, 12)));
    assert.ok(perseids && perseids.name === "Perseids" && perseids.intensity === 1);
    const geminids = A.meteorShower(new Date(Date.UTC(2026, 11, 14)));
    assert.ok(geminids && geminids.name === "Geminids" && geminids.intensity === 1);
    assert.equal(A.meteorShower(new Date(Date.UTC(2026, 2, 10))), null);
});
