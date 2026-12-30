// Unit tests for media/shared.js. Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../media/shared.js");

test("typeForCode maps every WMO code group", () => {
    const cases = {
        0: "clear", 1: "mainly-clear", 2: "partly-cloudy", 3: "overcast",
        45: "fog", 48: "fog", 51: "drizzle", 57: "drizzle",
        61: "light-rain", 66: "light-rain", 80: "light-rain",
        63: "rain", 81: "rain", 65: "heavy-rain", 67: "heavy-rain", 82: "heavy-rain",
        71: "light-snow", 77: "light-snow", 73: "snow", 85: "snow", 75: "heavy-snow", 86: "heavy-snow",
        95: "thunderstorm", 96: "hail", 99: "hail",
    };
    for (const [code, type] of Object.entries(cases)) {
        assert.equal(S.typeForCode(Number(code)), type, `code ${code}`);
    }
    assert.equal(S.typeForCode(1234), "partly-cloudy", "unknown codes fall back");
});

test("every known WMO code has a description and an icon", () => {
    for (const code of Object.keys(S.WMO).map(Number)) {
        assert.notEqual(S.describeCode(code), "Unknown");
        assert.ok(["clear", "partly", "cloud", "fog", "rain", "snow", "thunder"].includes(S.iconKind(code)));
    }
    assert.equal(S.describeCode(1234), "Unknown");
    assert.equal(S.iconKind(95), "thunder");
    assert.equal(S.iconKind(73), "snow");
    assert.equal(S.iconKind(61), "rain");
});

test("parseCoords accepts lat,lon and rejects bad input", () => {
    assert.deepEqual(S.parseCoords("18.52,73.85"), { lat: 18.52, lon: 73.85 });
    assert.deepEqual(S.parseCoords("  -33.9 , 151.2 "), { lat: -33.9, lon: 151.2 });
    assert.deepEqual(S.parseCoords("48 2"), { lat: 48, lon: 2 });
    assert.equal(S.parseCoords("Pune"), null);
    assert.equal(S.parseCoords("Paris, France"), null);
    assert.equal(S.parseCoords("91,0"), null, "latitude out of range");
    assert.equal(S.parseCoords("0,181"), null, "longitude out of range");
    assert.equal(S.parseCoords(""), null);
    assert.equal(S.parseCoords(null), null);
});

test("splitPlaceQuery separates the place from the country hint", () => {
    assert.deepEqual(S.splitPlaceQuery("Paris, France"), { place: "Paris", hint: "france" });
    assert.deepEqual(S.splitPlaceQuery("Pune"), { place: "Pune", hint: "" });
    assert.deepEqual(S.splitPlaceQuery("Springfield, Illinois, US"), { place: "Springfield", hint: "illinois us" });
});

test("pickGeocodeResult prefers the result matching the hint", () => {
    const results = [
        { name: "Paris", country: "France", country_code: "FR" },
        { name: "Paris", country: "United States", country_code: "US", admin1: "Texas" },
    ];
    assert.equal(S.pickGeocodeResult(results, "").country, "France");
    assert.equal(S.pickGeocodeResult(results, "texas").admin1, "Texas");
    assert.equal(S.pickGeocodeResult(results, "united states").country_code, "US");
    assert.equal(S.pickGeocodeResult(results, "nowhere").country, "France", "falls back to the first");
    assert.equal(S.pickGeocodeResult([], "x"), null);
    assert.equal(S.pickGeocodeResult(undefined, "x"), null);
});

const hourly = {
    time: ["2026-12-22T11:00", "2026-12-22T12:00", "2026-12-22T13:00", "2026-12-22T14:00",
        "2026-12-22T15:00", "2026-12-22T16:00", "2026-12-22T17:00"],
    temperature_2m: [20, 21, 22, 23, 24, 25, 26],
    weather_code: [0, 0, 61, 0, 2, 3, 95],
    precipitation_probability: [0, 0, 80, 10, 0, 5, 70],
    precipitation: [0, 0, 1.2, 0, 0, 0, 3],
    is_day: [1, 1, 1, 1, 1, 1, 0],
};

test("rainedRecently looks only at the last couple of hours", () => {
    assert.equal(S.rainedRecently(hourly, "2026-12-22T14:30"), true, "rain at 13:00");
    assert.equal(S.rainedRecently(hourly, "2026-12-22T16:30"), false, "13:00 is too long ago");
    assert.equal(S.rainedRecently(hourly, "2026-12-22T12:30"), false, "rain at 13:00 is in the future");
    assert.equal(S.rainedRecently(null, "2026-12-22T12:30"), false);
});

test("nextHours returns the slots after now", () => {
    const h = S.nextHours(hourly, "2026-12-22T14:15", 6);
    assert.deepEqual(h.map((x) => x.time), ["15:00", "16:00", "17:00"]);
    assert.equal(h[2].code, 95);
    assert.equal(h[2].isDay, false);
    assert.equal(h[0].pop, 0);
    assert.equal(S.nextHours(hourly, "2026-12-22T10:00", 2).length, 2);
    assert.deepEqual(S.nextHours(undefined, "x"), []);
});

test("nextDays skips today", () => {
    const daily = {
        time: ["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"],
        weather_code: [3, 2, 0, 61],
        temperature_2m_max: [31, 32, 33, 30],
        temperature_2m_min: [17, 18, 19, 16],
    };
    const d = S.nextDays(daily, 3);
    assert.deepEqual(d.map((x) => x.date), ["2026-12-23", "2026-12-24", "2026-12-25"]);
    assert.deepEqual(d[2], { date: "2026-12-25", code: 61, max: 30, min: 16 });
});

test("UV and AQI categories", () => {
    assert.equal(S.uvCategory(1), "low");
    assert.equal(S.uvCategory(4), "moderate");
    assert.equal(S.uvCategory(7), "high");
    assert.equal(S.uvCategory(9), "very high");
    assert.equal(S.uvCategory(12), "extreme");
    assert.equal(S.uvCategory(null), null);
    assert.equal(S.aqiCategory(40), "good");
    assert.equal(S.aqiCategory(110), "unhealthy for some");
    assert.equal(S.aqiCategory(400), "hazardous");
    assert.equal(S.aqiCategory(undefined), null);
});

test("seasonFor handles both hemispheres and the tropics", () => {
    const jan = new Date(Date.UTC(2026, 0, 15));
    const apr = new Date(Date.UTC(2026, 3, 15));
    const jul = new Date(Date.UTC(2026, 6, 15));
    const oct = new Date(Date.UTC(2026, 9, 15));
    assert.equal(S.seasonFor(jan, 48.8), "winter");
    assert.equal(S.seasonFor(apr, 48.8), "spring");
    assert.equal(S.seasonFor(jul, 48.8), "summer");
    assert.equal(S.seasonFor(oct, 48.8), "autumn");
    assert.equal(S.seasonFor(jan, -33.9), "summer", "Sydney in January");
    assert.equal(S.seasonFor(jul, -33.9), "winter");
    assert.equal(S.seasonFor(oct, -33.9), "spring");
    assert.equal(S.seasonFor(jan, 18.5), "summer", "tropics stay green");
});

test("parseKp reads both NOAA formats", () => {
    assert.equal(S.parseKp([["time_tag", "Kp"], ["2026-12-22 00:00", "2.33"], ["2026-12-22 03:00", "4.00"]]), 4);
    assert.equal(S.parseKp([{ time_tag: "a", Kp: 1.33 }, { time_tag: "b", Kp: 0.67 }]), 0.67);
    assert.equal(S.parseKp([]), null);
    assert.equal(S.parseKp({}), null);
});

test("auroraStrength grows with latitude and Kp", () => {
    assert.equal(S.auroraStrength(18.5, 9), 0, "never in the tropics");
    assert.equal(S.auroraStrength(48.8, 1), 0, "Paris on a quiet day");
    assert.ok(S.auroraStrength(48.8, 7) > 0, "Paris in a big storm");
    assert.ok(S.auroraStrength(69.6, 2) > 0.5, "Tromsø");
    assert.ok(S.auroraStrength(-69.6, 2) > 0.5, "southern lights too");
    assert.ok(S.auroraStrength(65, 6) > S.auroraStrength(65, 1));
    assert.equal(S.auroraStrength(62, null), 0.5, "fallback without Kp");
    assert.equal(S.auroraStrength(50, null), 0);
    for (const lat of [0, 40, 55, 70, 89]) {
        for (const kp of [0, 3, 9]) {
            const v = S.auroraStrength(lat, kp);
            assert.ok(v >= 0 && v <= 1, `in range for ${lat}/${kp}`);
        }
    }
});

test("auroraLevel turns strong Kp into a storm level above 1", () => {
    assert.equal(S.auroraLevel(0, 9), 0);
    assert.equal(S.auroraLevel(0.8, 2), 0.8, "quiet night stays normal");
    assert.equal(S.auroraLevel(1, 9), 2, "Kp 9 doubles it");
    assert.ok(S.auroraLevel(1, 7) > 1 && S.auroraLevel(1, 7) < 2);
    assert.equal(S.auroraLevel(0.5, null), 0.5, "no Kp, no storm");
});

test("normalizeCompanionName handles the awkward names", () => {
    assert.equal(S.normalizeCompanionName("Pikachu"), "pikachu");
    assert.equal(S.normalizeCompanionName("  Mr. Mime "), "mr-mime");
    assert.equal(S.normalizeCompanionName("Farfetch'd"), "farfetchd");
    assert.equal(S.normalizeCompanionName("Nidoran♀"), "nidoran-f");
    assert.equal(S.normalizeCompanionName("Nidoran♂"), "nidoran-m");
    assert.equal(S.normalizeCompanionName("Flabébé"), "flabebe");
    assert.equal(S.normalizeCompanionName("Type: Null"), "type-null");
    assert.equal(S.normalizeCompanionName("tapu koko"), "tapu-koko");
    assert.equal(S.normalizeCompanionName("25"), "25");
    assert.equal(S.normalizeCompanionName("<script>"), "");
    assert.equal(S.normalizeCompanionName(""), "");
    assert.equal(S.normalizeCompanionName(null), "");
});

test("companionSpriteUrls lists animated sprites first, then the static one", () => {
    const urls = S.companionSpriteUrls(25, false);
    assert.equal(urls.length, 3);
    assert.ok(urls[0].endsWith("/black-white/animated/25.gif"));
    assert.ok(urls[1].endsWith("/other/showdown/25.gif"));
    assert.ok(urls[2].endsWith("/sprites/pokemon/25.png"));
    for (const u of urls) assert.ok(u.startsWith("https://raw.githubusercontent.com/PokeAPI/sprites/"));
    assert.ok(S.companionSpriteUrls(25, true).every((u) => u.includes("/shiny/25.")));
});

test("formatAge", () => {
    assert.equal(S.formatAge(10 * 1000), "just now");
    assert.equal(S.formatAge(5 * 60000), "5 min old");
    assert.equal(S.formatAge(2 * 3600000), "2 h old");
    assert.equal(S.formatAge(3 * 86400000), "3 d old");
});

test("biomeFor picks climate-appropriate biomes deterministically", () => {
    assert.equal(S.biomeFor(25.2, 55.3), "desert", "Dubai");
    assert.equal(S.biomeFor(46.02, 7.75), "alpine", "Zermatt");
    assert.equal(S.biomeFor(69.65, 18.96), "tundra", "Tromsø");
    assert.equal(S.biomeFor(62.03, 129.73), "taiga", "Yakutsk");
    assert.equal(S.biomeFor(43.32, 11.33), "mediterranean", "Siena");
    assert.equal(S.biomeFor(-3.1, -60.02), "rainforest", "Manaus");
    assert.equal(S.biomeFor(-33.87, 151.21), "coastal", "Sydney");
    assert.equal(S.biomeFor(19.07, 72.88), "coastal", "Mumbai");
    const valid = new Set(["meadow", "alpine", "desert", "coastal", "city", "rainforest", "savanna", "steppe", "mediterranean", "taiga", "tundra"]);
    const b1 = S.biomeFor(18.52, 73.85);
    const b2 = S.biomeFor(18.52, 73.85);
    assert.equal(b1, b2, "deterministic");
    assert.ok(valid.has(b1));
});

// Facts measured on real data (Open-Meteo elevation + 2021-2025 archive), rounded.
const climate = (annualP, meanT, warmMonth, coldMonth, monthsAbove10, summerShare = 0.5, rain = {}) =>
    ({ annualP, meanT, warmMonth, coldMonth, monthsAbove10, summerShare,
        driestMonth: 30, summerDriest: 50, winterWettest: 60, ...rain });

test("classifyBiome picks the landscape from measured facts", () => {
    const b = (f) => S.classifyBiome(f).biome;
    // Mountains need relief; height alone is a high plain.
    assert.equal(b({ elevation: 1608, relief: 1590, sea: 0, climate: climate(1018, 4.4, 13.3, -5, 3), population: 5800 }), "alpine", "Zermatt");
    assert.equal(b({ elevation: 1612, relief: 749, sea: 0, climate: climate(432, 10, 23.9, -1, 6), population: 715522 }), "city", "Denver");
    assert.equal(b({ elevation: 1667, relief: 707, sea: 0, climate: climate(696, 18.9, 20.7, 17, 12), population: 2750547 }), "city", "Nairobi");
    assert.equal(b({ elevation: 3767, relief: 2173, sea: 0, climate: climate(770, 9.1, 10.7, 7, 3) }), "alpine", "La Paz");
    // The cold north beats the sea; deserts beat the sea; the sea beats a skyline.
    assert.equal(b({ elevation: 29, relief: 506, sea: 9, climate: climate(1588, 4.9, 11.3, -0.6, 2) }), "tundra", "Reykjavik");
    assert.equal(b({ elevation: 7, relief: 7, sea: 9, climate: climate(295, -8.9, 5.5, -25.6, 0) }), "tundra", "Utqiagvik");
    assert.equal(b({ elevation: 97, relief: 179, sea: 0, climate: climate(253, -7.2, 21.1, -39, 3) }), "taiga", "Yakutsk");
    assert.equal(b({ elevation: 92, relief: 125, sea: 0, climate: climate(704, 2.8, 17.3, -9.3, 3) }), "taiga", "Rovaniemi");
    assert.equal(b({ elevation: 6, relief: 108, sea: 3, climate: climate(97, 28.2, 35.3, 19, 12), population: 3000000 }), "desert", "Dubai");
    assert.equal(b({ elevation: 9, relief: 61, sea: 5, climate: climate(2422, 27, 29.8, 24, 12, 0.95), population: 12691836 }), "coastal", "Mumbai");
    // Hot semi-arid counts as desert; a monsoon city does not.
    assert.equal(b({ elevation: 335, relief: 165, sea: 0, climate: climate(346, 23.9, 35.9, 13, 12) }), "desert", "Phoenix");
    assert.equal(b({ elevation: 562, relief: 451, sea: 0, climate: climate(1087, 25.2, 29.9, 21, 12, 0.93), population: 3124458 }), "city", "Pune");
    // Tropics: wet all year is rainforest, a long dry season is savanna.
    assert.equal(b({ elevation: 71, relief: 233, sea: 0, climate: climate(4319, 25.9, 26.5, 25.4, 12, 0.5, { driestMonth: 179 }) }), "rainforest", "Borneo");
    assert.equal(b({ elevation: 32, relief: 54, sea: 0, climate: climate(1819, 27.4, 29.2, 26.4, 12, 0.5, { driestMonth: 45 }) }), "rainforest", "Manaus (Am)");
    assert.equal(b({ elevation: 1489, relief: 311, sea: 0, climate: climate(680, 22.1, 23.7, 21.3, 12, 0.5, { driestMonth: 5 }) }), "savanna", "Serengeti");
    assert.equal(b({ elevation: 562, relief: 451, sea: 0, climate: climate(1087, 25.2, 29.9, 22.3, 12, 0.93, { driestMonth: 1 }) }), "savanna", "Pune countryside");
    // Steppe and Mediterranean.
    assert.equal(b({ elevation: 1560, relief: 537, sea: 0, climate: climate(374, 2.1, 18.2, -15, 5, 0.8, { winterWettest: 15 }) }), "steppe", "Mongolia");
    assert.equal(b({ elevation: 760, relief: 117, sea: 0, climate: climate(557, 14.1, 26.8, -0.4, 7, 0.75, { summerDriest: 32, winterWettest: 46 }) }), "steppe", "Dodge City");
    assert.equal(b({ elevation: 344, relief: 430, sea: 0, climate: climate(862, 14.3, 25.1, 5.4, 7, 0.3, { summerDriest: 24, winterWettest: 97 }) }), "mediterranean", "Siena");
    assert.equal(b({ elevation: 667, relief: 338, sea: 0, climate: climate(553, 15.6, 27.7, 5.2, 7, 0.25, { summerDriest: 2, winterWettest: 101 }) }), "mediterranean", "Madrid");
    // Palms on tropical coasts only.
    assert.equal(S.classifyBiome({ elevation: 9, sea: 5, climate: climate(2422, 27, 29.8, 24, 12) }).tropical, true);
    assert.equal(S.classifyBiome({ elevation: 64, sea: 5, climate: climate(674, 17.1, 22.7, 11, 12) }).tropical, false);
    assert.equal(b({ elevation: 286, relief: 98, sea: 0, climate: climate(889, 10.8, 23.9, -6, 7), population: 66258 }), "meadow", "Ames");
    // Missing parts still give an answer.
    assert.equal(b({ elevation: 20, relief: 0, sea: 0, climate: null, population: 0 }), "meadow");
    assert.match(S.classifyBiome({ elevation: 9, sea: 5 }).why, /sea/);
});

test("terrainPoints and terrainFacts find the sea and the relief", () => {
    const pts = S.terrainPoints(19.07, 72.88);
    assert.equal(pts.lats.length, 29);
    assert.equal(pts.near.length, 16);
    assert.equal(pts.far.length, 12);
    assert.ok(Math.abs(pts.lats[pts.near[0]] - 19.07 - 4 / 111.32) < 1e-3, "first near point is 4 km north");
    const elev = pts.lats.map((_, i) => (i === 0 ? 9 : pts.near.includes(i) && i % 3 === 0 ? 0 : 40 + i));
    const f = S.terrainFacts(elev, pts);
    assert.equal(f.elevation, 9);
    assert.ok(f.sea >= 2);
    assert.equal(f.relief, Math.max(...pts.far.map((i) => 40 + i)) - 9);
});

test("climateFromDaily averages months over any number of years", () => {
    const time = [];
    const temperature_2m_mean = [];
    const precipitation_sum = [];
    for (const y of [2024, 2025]) {
        for (let m = 1; m <= 12; m++) {
            for (let d = 1; d <= 28; d++) {
                time.push(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
                temperature_2m_mean.push(m <= 6 ? 20 : 0); // warm first half
                precipitation_sum.push(m <= 6 ? 1 : 0); // rain only in the first half
            }
        }
    }
    const c = S.climateFromDaily({ time, temperature_2m_mean, precipitation_sum }, 45);
    assert.equal(c.warmMonth, 20);
    assert.equal(c.coldMonth, 0);
    assert.equal(c.monthsAbove10, 6);
    assert.ok(Math.abs(c.annualP - 6 * 30.44) < 1, "one year of rain, not two");
    assert.ok(Math.abs(c.summerShare - 3 / 6) < 1e-9, "Apr-Jun of Jan-Jun");
    assert.equal(c.driestMonth, 0);
    assert.equal(c.summerDriest, 0, "Jul-Sep are dry");
    assert.ok(Math.abs(c.winterWettest - 30.44) < 0.01, "Jan-Mar get rain");
    assert.equal(S.climateFromDaily({ time: ["2025-01-01"], temperature_2m_mean: [1], precipitation_sum: [0] }, 0), null);
});

test("formatWind converts km/h, mph, and m/s", () => {
    assert.equal(S.formatWind(16, "kmh", "°C"), "16 km/h");
    assert.equal(S.formatWind(16, "auto", "°C"), "16 km/h");
    assert.equal(S.formatWind(16, "auto", "°F"), "10 mph");
    assert.equal(S.formatWind(36, "ms", "°C"), "10.0 m/s");
    assert.equal(S.formatWind(10, "mph", "°C"), "6 mph");
});

test("alertsFor derives upcoming precip, UV, AQI, and aurora alerts", () => {
    const a = S.alertsFor({
        code: 1,
        uv: 8,
        aqi: 165,
        kp: 6.2,
        aurora: 0.7,
        hours: [{ time: "14:00", code: 61, pop: 80 }],
    });
    assert.equal(a.length, 4);
    assert.ok(a.some((x) => x.text.includes("Rain")));
    assert.ok(a.some((x) => x.text.includes("UV 8")));
    assert.ok(a.some((x) => x.text.includes("AQI")));
    assert.ok(a.some((x) => x.text.includes("Kp 6.2")));
    assert.deepEqual(S.alertsFor(null), []);
});

test("isSpriteFile accepts safe image filenames only", () => {
    assert.equal(S.isSpriteFile("cat.gif"), true);
    assert.equal(S.isSpriteFile("fox.PNG"), true);
    assert.equal(S.isSpriteFile("dog.webp"), true);
    assert.equal(S.isSpriteFile("readme.txt"), false);
    assert.equal(S.isSpriteFile("../evil.png"), false);
});

test("clockHand: the sun is the hand by day, the moon by night", () => {
    const sr = 7 * 60, ss = 18 * 60; // an 11-hour day, a 13-hour night
    assert.deepEqual(S.clockHand(sr, sr, ss), { day: true, q: 0 });
    assert.equal(S.clockHand(12.5 * 60, sr, ss).q, 0.5);
    assert.equal(S.clockHand(ss, sr, ss).day, false);
    assert.equal(S.clockHand(ss, sr, ss).q, 0);
    const midnight = S.clockHand(0, sr, ss);
    assert.equal(midnight.day, false);
    assert.ok(Math.abs(midnight.q - 6 / 13) < 1e-9, "midnight is 6 of 13 night hours in");
    assert.ok(S.clockHand(sr - 1, sr, ss).q < 1, "just before sunrise the moon is nearly set");
});

test("clockHourQ: hours land on the half they belong to", () => {
    const sr = 7 * 60, ss = 18 * 60;
    assert.equal(S.clockHourQ(7, sr, ss - sr), 0);
    assert.equal(S.clockHourQ(18, sr, ss - sr), 1);
    assert.ok(S.clockHourQ(21, sr, ss - sr) > 1, "night hours are off the day half");
    assert.ok(Math.abs(S.clockHourQ(0, ss, 1440 - (ss - sr)) - 6 / 13) < 1e-9);
    assert.equal(S.clockHourQ(7, ss, 1440 - (ss - sr)), 1);
});
