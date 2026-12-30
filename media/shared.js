// Pixel Weather — pure helpers shared by the extension host (require) and the
// webview (<script>, exposed as window.PW_SHARED). No DOM, no vscode API, so
// everything here is unit-tested in test/shared.test.js.
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.PW_SHARED = factory();
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    /** WMO weather interpretation codes, as used by Open-Meteo. */
    const WMO = {
        0: "Clear sky",
        1: "Mainly clear",
        2: "Partly cloudy",
        3: "Overcast",
        45: "Fog",
        48: "Rime fog",
        51: "Light drizzle",
        53: "Drizzle",
        55: "Dense drizzle",
        56: "Freezing drizzle",
        57: "Freezing drizzle",
        61: "Light rain",
        63: "Rain",
        65: "Heavy rain",
        66: "Freezing rain",
        67: "Freezing rain",
        71: "Light snow",
        73: "Snow",
        75: "Heavy snow",
        77: "Snow grains",
        80: "Rain showers",
        81: "Rain showers",
        82: "Violent showers",
        85: "Snow showers",
        86: "Heavy snow showers",
        95: "Thunderstorm",
        96: "Thunderstorm, hail",
        99: "Thunderstorm, hail",
    };

    function describeCode(code) {
        return WMO[code] || "Unknown";
    }

    /** Map a WMO code to one of the scene's visual weather types. */
    function typeForCode(c) {
        if (c === 0) return "clear";
        if (c === 1) return "mainly-clear";
        if (c === 2) return "partly-cloudy";
        if (c === 3) return "overcast";
        if (c === 45 || c === 48) return "fog";
        if (c >= 51 && c <= 57) return "drizzle";
        if (c === 61 || c === 66 || c === 80) return "light-rain";
        if (c === 63 || c === 81) return "rain";
        if (c === 65 || c === 67 || c === 82) return "heavy-rain";
        if (c === 71 || c === 77) return "light-snow";
        if (c === 73 || c === 85) return "snow";
        if (c === 75 || c === 86) return "heavy-snow";
        if (c === 95) return "thunderstorm";
        if (c === 96 || c === 99) return "hail";
        return "partly-cloudy";
    }

    /** Small forecast icon family for a WMO code. */
    function iconKind(code) {
        if (code >= 95) return "thunder";
        if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
        if (code >= 51) return "rain";
        if (code === 45 || code === 48) return "fog";
        if (code === 3) return "cloud";
        if (code === 2 || code === 1) return "partly";
        return "clear";
    }

    function isPrecipCode(code) {
        return code >= 51 && code !== 45 && code !== 48;
    }

    /** Parse "lat,lon" or "lat lon"; returns null if not coordinates or out of range. */
    function parseCoords(query) {
        const m = String(query || "")
            .trim()
            .match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
        if (!m) return null;
        const lat = parseFloat(m[1]);
        const lon = parseFloat(m[2]);
        if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
        return { lat, lon };
    }

    /** Split "Paris, France" into the place to search for and a lowercase hint. */
    function splitPlaceQuery(query) {
        const [place, ...rest] = String(query || "").split(",").map((s) => s.trim());
        return { place: place || "", hint: rest.join(" ").toLowerCase() };
    }

    /** Pick the geocoding result whose country/region matches the hint, else the first. */
    function pickGeocodeResult(results, hint) {
        if (!results || !results.length) return null;
        if (hint) {
            const match = results.find((r) =>
                [r.country, r.country_code, r.admin1, r.admin2]
                    .filter(Boolean)
                    .some((v) => String(v).toLowerCase().includes(hint))
            );
            if (match) return match;
        }
        return results[0];
    }

    /** Did it rain during the hours before `nowIso`? Used to decide on a rainbow. */
    function rainedRecently(hourly, nowIso, hoursBack = 2) {
        if (!hourly || !hourly.time) return false;
        const now = Date.parse(nowIso + "Z");
        for (let i = 0; i < hourly.time.length; i++) {
            const t = Date.parse(hourly.time[i] + "Z");
            if (t > now || now - t > hoursBack * 3600000) continue;
            const code = hourly.weather_code ? hourly.weather_code[i] : 0;
            const mm = hourly.precipitation ? hourly.precipitation[i] : 0;
            if (mm > 0.1 || (isPrecipCode(code) && code < 71)) return true;
        }
        return false;
    }

    /** Next `count` hourly slots after `nowIso`. */
    function nextHours(hourly, nowIso, count = 6) {
        if (!hourly || !hourly.time) return [];
        const out = [];
        for (let i = 0; i < hourly.time.length && out.length < count; i++) {
            if (hourly.time[i] <= nowIso) continue;
            const slot = {
                time: hourly.time[i].slice(11, 16),
                iso: hourly.time[i],
                code: hourly.weather_code[i],
                temp: hourly.temperature_2m[i],
                pop: hourly.precipitation_probability ? hourly.precipitation_probability[i] : null,
                isDay: hourly.is_day ? hourly.is_day[i] === 1 : true,
            };
            if (hourly.cloud_cover) slot.cloudCover = hourly.cloud_cover[i];
            if (hourly.wind_speed_10m) slot.windSpeed = hourly.wind_speed_10m[i];
            if (hourly.precipitation) slot.precipitation = hourly.precipitation[i];
            out.push(slot);
        }
        return out;
    }

    /** Days after today from an Open-Meteo `daily` block. */
    function nextDays(daily, count = 3) {
        if (!daily || !daily.time) return [];
        const out = [];
        for (let i = 1; i < daily.time.length && out.length < count; i++) {
            out.push({
                date: daily.time[i],
                code: daily.weather_code ? daily.weather_code[i] : 2,
                max: daily.temperature_2m_max[i],
                min: daily.temperature_2m_min[i],
            });
        }
        return out;
    }

    function uvCategory(uv) {
        if (uv == null || !Number.isFinite(uv)) return null;
        if (uv < 3) return "low";
        if (uv < 6) return "moderate";
        if (uv < 8) return "high";
        if (uv < 11) return "very high";
        return "extreme";
    }

    /** US AQI categories (EPA). */
    function aqiCategory(aqi) {
        if (aqi == null || !Number.isFinite(aqi)) return null;
        if (aqi <= 50) return "good";
        if (aqi <= 100) return "moderate";
        if (aqi <= 150) return "unhealthy for some";
        if (aqi <= 200) return "unhealthy";
        if (aqi <= 300) return "very unhealthy";
        return "hazardous";
    }

    /**
     * Meteorological season for a date and latitude. The southern hemisphere is
     * shifted by six months; the tropics stay green all year ("summer").
     */
    function seasonFor(date, lat) {
        if (Math.abs(lat) < 23.5) return "summer";
        let m = date.getUTCMonth(); // 0 = Jan
        if (lat < 0) m = (m + 6) % 12;
        if (m === 11 || m <= 1) return "winter";
        if (m <= 4) return "spring";
        if (m <= 7) return "summer";
        return "autumn";
    }

    /** Latest planetary Kp from NOAA's JSON (array-of-arrays or array-of-objects). */
    function parseKp(json) {
        if (!Array.isArray(json) || !json.length) return null;
        for (let i = json.length - 1; i >= 0; i--) {
            const row = json[i];
            let v = null;
            if (Array.isArray(row)) v = parseFloat(row[1]);
            else if (row && typeof row === "object") v = parseFloat(row.Kp != null ? row.Kp : row.kp_index);
            if (Number.isFinite(v)) return v;
        }
        return null;
    }

    /**
     * How strong the northern/southern lights should look (0..1). The auroral
     * oval reaches lower latitudes as Kp rises: roughly 66° at Kp 0 down to
     * about 50° at Kp 5+. Without Kp we fall back to "only far north/south".
     */
    function auroraStrength(lat, kp) {
        const a = Math.abs(lat);
        if (kp == null || !Number.isFinite(kp)) return a > 60 ? 0.5 : a > 55 ? 0.25 : 0;
        const edge = 66 - 3.2 * kp;
        if (a < edge - 2) return 0;
        return Math.max(0, Math.min(1, (a - (edge - 2)) / 8 + kp / 12));
    }

    /**
     * Aurora drawing level: 0..1 is a normal display, above 1 a geomagnetic storm
     * (taller, faster curtains with red tops). Storms start around Kp 5.
     */
    function auroraLevel(strength, kp) {
        if (!strength) return 0;
        const storm = Number.isFinite(kp) ? Math.max(0, Math.min(1, (kp - 5) / 4)) : 0;
        return strength * (1 + storm);
    }

    /**
     * Turn what a user types ("Mr. Mime", "Nidoran♀", "25") into a catalogue
     * identifier ("mr-mime", "nidoran-f", "25"). Returns ""
     * when nothing usable is left.
     */
    function normalizeCompanionName(input) {
        let s = String(input == null ? "" : input).trim().toLowerCase();
        s = s.replace(/♀/g, "-f").replace(/♂/g, "-m");
        s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // Flabébé -> flabebe
        s = s.replace(/['’.:]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-");
        s = s.replace(/^-|-$/g, "");
        return /^[a-z0-9-]+$/.test(s) ? s : "";
    }

    /**
     * Sprite URLs from the community sprite repository, best first: Black/White
     * animated GIF, Showdown animated GIF, then the static front sprite.
     */
    function companionSpriteUrls(id, alt) {
        const base = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";
        const sh = alt ? "shiny/" : "";
        return [
            `${base}/versions/generation-v/black-white/animated/${sh}${id}.gif`,
            `${base}/other/showdown/${sh}${id}.gif`,
            `${base}/${sh}${id}.png`,
        ];
    }

    /**
     * Offline guess of the biome for a location when `biome` is "auto" and it could not
     * be measured: coarse boxes for famous regions, then latitude belts.
     */
    function biomeFor(lat, lon) {
        const aLat = Math.abs(lat || 0);
        const lo = lon || 0;
        // Desert belts: Sahara/Arabia, SW US/Mexico, Australian Outback, Atacama.
        if (
            (lat >= 15 && lat <= 34 && lo >= -16 && lo <= 62) ||
            (lat >= 22 && lat <= 38 && lo >= -118 && lo <= -102) ||
            (lat >= -31 && lat <= -19 && lo >= 117 && lo <= 142) ||
            (lat >= -27 && lat <= -18 && lo >= -71 && lo <= -67)
        ) return "desert";
        // Far north and south: treeless tundra, then the boreal forest belt.
        if (aLat >= 66) return "tundra";
        if (aLat >= 58) return "taiga";
        // Alpine regions: major mountain belts.
        if (
            (lat >= 44 && lat <= 48 && lo >= 5 && lo <= 16) || // Alps
            (lat >= 27 && lat <= 36 && lo >= 74 && lo <= 97) || // Himalayas
            (lat >= 37 && lat <= 44 && lo >= -112 && lo <= -104) // Rockies
        ) return "alpine";
        // Well-known coastal metros / regions.
        if (
            (lat >= 34 && lat <= 37 && lo >= 138 && lo <= 142) || // Tokyo bay
            (lat >= 36 && lat <= 40 && lo >= -124 && lo <= -121) || // SF / Monterey
            (lat >= -35 && lat <= -32 && lo >= 150 && lo <= 152) || // Sydney
            (lat >= 25 && lat <= 27 && lo >= -81 && lo <= -79) || // Miami
            (lat >= 38 && lat <= 40 && lo >= -10 && lo <= -8) || // Lisbon
            (lat >= 18 && lat <= 20 && lo >= 72.5 && lo <= 73.2) || // Mumbai
            (lat >= 20 && lat <= 23 && lo >= -160 && lo <= -154) // Hawaii
        ) return "coastal";
        // Broad climate belts.
        if (lat >= 35 && lat <= 45 && lo >= -10 && lo <= 36) return "mediterranean";
        if (lat >= 42 && lat <= 52 && lo >= 50 && lo <= 120) return "steppe"; // Kazakh & Mongol steppe
        if (aLat < 10) return "rainforest";
        if (aLat < 20) return "savanna";
        return "meadow";
    }

    // ---------- real-data biome classification ----------
    // `biomeFor` above is only the offline fallback. With a network, the extension
    // measures the place: a ring of elevation samples (sea cells read exactly 0 m in
    // the Copernicus DEM that Open-Meteo serves), last year's daily temperature and
    // rain, and the population of the named place.

    const NEAR_KM = [4, 10]; // rings used to find the sea
    const FAR_KM = 25; // ring used for mountain relief

    /**
     * Sample points around a location: the centre first, then 8 points on each near
     * ring and 12 on the far ring. Returns { lats, lons, near: [indices], far: [indices] }.
     */
    function terrainPoints(lat, lon) {
        const lats = [lat];
        const lons = [lon];
        const near = [];
        const far = [];
        const kmLon = 111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180));
        const ring = (km, n, into) => {
            for (let i = 0; i < n; i++) {
                const a = (i / n) * 2 * Math.PI;
                into.push(lats.length);
                lats.push(+(lat + (km / 111.32) * Math.cos(a)).toFixed(4));
                lons.push(+(lon + (km / kmLon) * Math.sin(a)).toFixed(4));
            }
        };
        NEAR_KM.forEach((km) => ring(km, 8, near));
        ring(FAR_KM, 12, far);
        return { lats, lons, near, far };
    }

    /** Elevation facts from the samples of terrainPoints: centre height, sea cells, relief. */
    function terrainFacts(elevations, pts) {
        const e = elevations.map((v) => (Number.isFinite(v) ? v : null));
        const centre = e[0];
        const sea = pts.near.filter((i) => e[i] === 0).length + (centre === 0 ? 2 : 0);
        const land = [centre, ...pts.far.map((i) => e[i])].filter((v) => v !== null && v !== 0);
        const relief = land.length ? Math.max(...land) - Math.min(...land) : 0;
        return { elevation: centre, sea, relief };
    }

    /**
     * Typical-year climate from Open-Meteo archive daily data (one year or several,
     * averaged per calendar month): rain per year (mm), mean
     * temperature, warmest and coldest monthly means, months above 10 °C, and the
     * share of rain falling in the local summer half-year (Köppen needs it).
     */
    function climateFromDaily(daily, lat) {
        if (!daily || !Array.isArray(daily.time)) return null;
        const sum = Array(12).fill(0);
        const n = Array(12).fill(0);
        const rain = Array(12).fill(0);
        daily.time.forEach((day, i) => {
            const m = Number(String(day).slice(5, 7)) - 1;
            const t = daily.temperature_2m_mean[i];
            const p = daily.precipitation_sum[i];
            if (m < 0 || m > 11) return;
            if (Number.isFinite(t)) { sum[m] += t; n[m]++; }
            if (Number.isFinite(p)) rain[m] += p;
        });
        if (n.some((c) => c === 0)) return null; // a whole month missing: not trustworthy
        const monthly = sum.map((s, i) => s / n[i]);
        const monthRain = rain.map((r, i) => (r / n[i]) * 30.44); // mean month, any number of years
        const annualP = monthRain.reduce((a, b) => a + b, 0);
        const summer = lat >= 0 ? [3, 4, 5, 6, 7, 8] : [9, 10, 11, 0, 1, 2]; // Apr-Sep north
        const summerP = summer.reduce((a, m) => a + monthRain[m], 0);
        const winter = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter((m) => !summer.includes(m));
        return {
            annualP: Math.round(annualP),
            driestMonth: Math.min(...monthRain),
            summerDriest: Math.min(...summer.map((m) => monthRain[m])),
            winterWettest: Math.max(...winter.map((m) => monthRain[m])),
            meanT: monthly.reduce((a, b) => a + b, 0) / 12,
            warmMonth: Math.max(...monthly),
            coldMonth: Math.min(...monthly),
            monthsAbove10: monthly.filter((t) => t >= 10).length,
            summerShare: annualP > 0 ? summerP / annualP : 0.5,
        };
    }

    const CITY_POPULATION = 500000;

    /**
     * Pick the biome from measured facts { elevation, sea, relief, climate, population },
     * any of which may be missing. The climate tests follow Köppen. Order matters:
     * mountains and the cold north win even by the sea, real deserts stay deserts on
     * the coast (Dubai), the sea beats a skyline (Mumbai), a big city beats the
     * countryside, then the climate decides the countryside.
     * Returns { biome, why, tropical }: `why` is a short human reason and `tropical`
     * (no month below 18 °C) puts palms on a tropical coast.
     */
    function classifyBiome(f) {
        const c = f.climate || null;
        const tropical = !!(c && c.coldMonth >= 18);
        const out = (biome, why) => ({ biome, why, tropical });
        const elev = Number.isFinite(f.elevation) ? f.elevation : null;
        const relief = f.relief || 0;
        // Height alone is not mountains: Denver, Nairobi and Johannesburg sit on high
        // plains. Only very high places count without relief (La Paz, Lhasa).
        if (elev !== null && elev >= 2500) return out("alpine", `${Math.round(elev)} m above sea level`);
        if (elev !== null && elev >= 800 && relief >= 1000) {
            return out("alpine", `mountains: ${Math.round(relief)} m of relief nearby`);
        }
        if (c && c.warmMonth < 10) return out("tundra", "tundra: no month above 10 °C");
        // Subarctic: few warm months. Continental winters grow boreal forest (Dfc);
        // mild oceanic ones stay treeless and windswept (Iceland, Cfc).
        const subarctic = c && c.warmMonth < 22 && (c.monthsAbove10 < 4 || (c.monthsAbove10 <= 4 && c.coldMonth <= -10));
        if (subarctic && c.coldMonth <= -3) return out("taiga", `boreal: ${c.monthsAbove10} months above 10 °C`);
        if (subarctic) return out("tundra", `subpolar: ${c.monthsAbove10} months above 10 °C`);
        let arid = false;
        let strictArid = false;
        if (c) {
            // Köppen arid threshold (mm): 20 x mean temperature, plus 280 when rain
            // comes in summer, 140 when mixed. Below half of it is true desert (BW).
            // Very hot semi-arid places also count: the reanalysis grid reads wetter
            // than desert cities (Phoenix: ~350 mm against ~200 mm measured).
            const extra = c.summerShare >= 0.7 ? 280 : c.summerShare <= 0.3 ? 0 : 140;
            const threshold = Math.max(0, 20 * c.meanT + extra);
            const hotSteppe = c.warmMonth >= 30 && c.annualP < threshold * 0.75;
            if (c.annualP < threshold * 0.5 || hotSteppe) return out("desert", `dry: ${c.annualP} mm of rain a year`);
            // Semi-arid steppe (BS), with a margin for the same wet bias, or the cold
            // continental signature: hard winters and little rain (Mongolia, Kazakhstan).
            strictArid = c.annualP < threshold;
            arid = c.annualP < threshold * 1.25 || (c.coldMonth <= -10 && c.warmMonth >= 18 && c.annualP < 450);
        }
        if (f.sea >= 2) return out("coastal", "the sea is within 10 km");
        if (f.population >= CITY_POPULATION) {
            return out("city", `city of ${(f.population / 1e6).toFixed(1)} million people`);
        }
        if (c && tropical) {
            // Af: wet all year; Am: a short dry season the monsoon makes up for. Aw and
            // tropical steppe (BSh) dry out for months: grassland with scattered trees.
            const dry = Math.round(c.driestMonth);
            if (!arid && (dry >= 60 || dry >= 100 - c.annualP / 25)) {
                return out("rainforest", `tropical rainforest: ${c.annualP} mm of rain a year`);
            }
            return out("savanna", `tropical with a dry season (${dry} mm in the driest month)`);
        }
        const steppe = out("steppe", `semi-arid: ${c ? c.annualP : 0} mm of rain a year`);
        if (strictArid) return steppe;
        // Cs: dry summers (driest summer month under 40 mm and a third of the wettest
        // winter month) with mild winters. Checked before the steppe margin so that
        // borderline places such as Madrid stay Mediterranean.
        if (c && c.coldMonth > -3 && c.summerDriest < 40 && c.summerDriest < c.winterWettest / 3) {
            return out("mediterranean", "dry summers and wet winters");
        }
        if (arid) return steppe;
        return out("meadow", "temperate countryside");
    }

    /** Format wind speed (input in km/h) according to windUnits and temp units. */
    function formatWind(kmh, windUnits = "auto", tempUnits = "°C") {
        const v = Number.isFinite(kmh) ? kmh : 0;
        const unit = windUnits === "auto" ? (tempUnits === "°F" ? "mph" : "kmh") : windUnits;
        if (unit === "mph") return `${Math.round(v * 0.621371)} mph`;
        if (unit === "ms") return `${(v / 3.6).toFixed(1)} m/s`;
        return `${Math.round(v)} km/h`;
    }

    /**
     * Derive gentle heads-up alerts from already-fetched weather/extras data.
     * Returns [{ id, icon, text }].
     */
    function alertsFor(data) {
        if (!data) return [];
        const out = [];
        const curPrecip = isPrecipCode(data.code);
        if (!curPrecip && Array.isArray(data.hours)) {
            const next2 = data.hours.slice(0, 2);
            const soon = next2.find((h) => isPrecipCode(h.code) || (h.pop != null && h.pop >= 65));
            if (soon) {
                const kind = soon.code >= 95 ? "Storm" : (soon.code >= 71 && soon.code <= 77) || soon.code === 85 || soon.code === 86 ? "Snow" : "Rain";
                out.push({ id: `precip-${soon.time}`, icon: kind === "Storm" ? "⛈️" : kind === "Snow" ? "❄️" : "🌧️", text: `${kind} expected around ${soon.time}` });
            }
        }
        if (Number.isFinite(data.uv) && data.uv >= 6) {
            out.push({ id: "uv-high", icon: "☀️", text: `UV ${Math.round(data.uv)} (${uvCategory(data.uv)})` });
        }
        if (Number.isFinite(data.aqi) && data.aqi >= 151) {
            out.push({ id: "aqi-poor", icon: "😷", text: `Air quality ${Math.round(data.aqi)} AQI (${aqiCategory(data.aqi)})` });
        }
        if (Number.isFinite(data.kp) && data.kp >= 5 && (data.aurora || 0) > 0.2) {
            out.push({ id: `aurora-kp-${Math.floor(data.kp)}`, icon: "🌌", text: `Kp ${data.kp.toFixed(1)} — aurora possible tonight` });
        }
        return out;
    }

    /** Check whether a filename is a safe local companion sprite image. */
    function isSpriteFile(name) {
        return /\.(gif|png|webp)$/i.test(String(name || "")) && !/[\\/]/.test(String(name || ""));
    }

    function formatAge(ms) {
        const min = Math.max(0, Math.round(ms / 60000));
        if (min < 1) return "just now";
        if (min < 60) return `${min} min old`;
        const h = Math.round(min / 60);
        if (h < 48) return `${h} h old`;
        return `${Math.round(h / 24)} d old`;
    }

    /**
     * Clock dial hand for minute `m` of the day, with sunrise `sr` and sunset `ss` in
     * minutes. The sun is the hand by day and the moon by night; `q` is how far along its
     * half the hand is, 0 at its rise and 1 at its set.
     */
    function clockHand(m, sr, ss) {
        const dayLen = ss - sr;
        if (m >= sr && m < ss) return { day: true, q: (m - sr) / dayLen };
        return { day: false, q: ((m - ss + 1440) % 1440) / (1440 - dayLen) };
    }

    /** Where hour `h` sits on the half of the dial that starts at minute `start` and lasts `span`. */
    function clockHourQ(h, start, span) {
        return ((((h * 60 - start) % 1440) + 1440) % 1440) / span;
    }

    return {
        clockHand,
        clockHourQ,
        WMO,
        describeCode,
        typeForCode,
        iconKind,
        isPrecipCode,
        parseCoords,
        splitPlaceQuery,
        pickGeocodeResult,
        rainedRecently,
        nextHours,
        nextDays,
        uvCategory,
        aqiCategory,
        seasonFor,
        parseKp,
        auroraStrength,
        auroraLevel,
        normalizeCompanionName,
        companionSpriteUrls,
        biomeFor,
        terrainPoints,
        terrainFacts,
        climateFromDaily,
        classifyBiome,
        formatWind,
        alertsFor,
        isSpriteFile,
        formatAge,
    };
});
