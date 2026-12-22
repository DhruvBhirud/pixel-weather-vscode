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
            out.push({
                time: hourly.time[i].slice(11, 16),
                code: hourly.weather_code[i],
                temp: hourly.temperature_2m[i],
                pop: hourly.precipitation_probability ? hourly.precipitation_probability[i] : null,
                isDay: hourly.is_day ? hourly.is_day[i] === 1 : true,
            });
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
     * Turn what a user types ("Mr. Mime", "Farfetch'd", "Nidoran♀", "25") into a
     * PokeAPI identifier ("mr-mime", "farfetchd", "nidoran-f", "25"). Returns ""
     * when nothing usable is left.
     */
    function normalizePokemonName(input) {
        let s = String(input == null ? "" : input).trim().toLowerCase();
        s = s.replace(/♀/g, "-f").replace(/♂/g, "-m");
        s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // Flabébé -> flabebe
        s = s.replace(/['’.:]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-");
        s = s.replace(/^-|-$/g, "");
        return /^[a-z0-9-]+$/.test(s) ? s : "";
    }

    /**
     * Sprite URLs from the PokeAPI/sprites repository, best first: Black/White
     * animated GIF, Showdown animated GIF, then the static front sprite.
     */
    function pokemonSpriteUrls(id, shiny) {
        const base = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";
        const sh = shiny ? "shiny/" : "";
        return [
            `${base}/versions/generation-v/black-white/animated/${sh}${id}.gif`,
            `${base}/other/showdown/${sh}${id}.gif`,
            `${base}/${sh}${id}.png`,
        ];
    }

    function formatAge(ms) {
        const min = Math.max(0, Math.round(ms / 60000));
        if (min < 1) return "just now";
        if (min < 60) return `${min} min old`;
        const h = Math.round(min / 60);
        if (h < 48) return `${h} h old`;
        return `${Math.round(h / 24)} d old`;
    }

    return {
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
        normalizePokemonName,
        pokemonSpriteUrls,
        formatAge,
    };
});
