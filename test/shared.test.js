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

test("normalizePetName handles the awkward names", () => {
    assert.equal(S.normalizePetName("Pikachu"), "pikachu");
    assert.equal(S.normalizePetName("  Mr. Mime "), "mr-mime");
    assert.equal(S.normalizePetName("Farfetch'd"), "farfetchd");
    assert.equal(S.normalizePetName("Nidoran♀"), "nidoran-f");
    assert.equal(S.normalizePetName("Nidoran♂"), "nidoran-m");
    assert.equal(S.normalizePetName("Flabébé"), "flabebe");
    assert.equal(S.normalizePetName("Type: Null"), "type-null");
    assert.equal(S.normalizePetName("tapu koko"), "tapu-koko");
    assert.equal(S.normalizePetName("25"), "25");
    assert.equal(S.normalizePetName("<script>"), "");
    assert.equal(S.normalizePetName(""), "");
    assert.equal(S.normalizePetName(null), "");
});

test("petSpriteUrls lists animated sprites first, then the static one", () => {
    const urls = S.petSpriteUrls(25, false);
    assert.equal(urls.length, 3);
    assert.ok(urls[0].endsWith("/black-white/animated/25.gif"));
    assert.ok(urls[1].endsWith("/other/showdown/25.gif"));
    assert.ok(urls[2].endsWith("/sprites/pokemon/25.png"));
    for (const u of urls) assert.ok(u.startsWith("https://raw.githubusercontent.com/PokeAPI/sprites/"));
    assert.ok(S.petSpriteUrls(25, true).every((u) => u.includes("/shiny/25.")));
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
    assert.equal(S.biomeFor(69.65, 18.96), "alpine", "Tromsø");
    assert.equal(S.biomeFor(-33.87, 151.21), "coastal", "Sydney");
    assert.equal(S.biomeFor(19.07, 72.88), "coastal", "Mumbai");
    const valid = new Set(["meadow", "alpine", "desert", "coastal", "city"]);
    const b1 = S.biomeFor(18.52, 73.85);
    const b2 = S.biomeFor(18.52, 73.85);
    assert.equal(b1, b2, "deterministic");
    assert.ok(valid.has(b1));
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
