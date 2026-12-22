// Pixel Weather — moon position, illumination and rise/set times.
// Low-precision formulas after Astronomy Answers (aa.quae.nl), the same ones
// popularised by SunCalc (BSD-2, Vladimir Agafonkin). Accurate to a few
// minutes, which is plenty for a pixel moon. Shared by the webview
// (window.PW_ASTRO) and the tests (require).
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.PW_ASTRO = factory();
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    const PI = Math.PI;
    const rad = PI / 180;
    const DAY_MS = 86400000;
    const J1970 = 2440588;
    const J2000 = 2451545;
    const E = rad * 23.4397; // obliquity of the Earth

    const toDays = (ms) => ms / DAY_MS - 0.5 + J1970 - J2000;
    const rightAscension = (l, b) =>
        Math.atan2(Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E), Math.cos(l));
    const declination = (l, b) =>
        Math.asin(Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l));
    const azimuth = (H, phi, dec) =>
        Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
    const altitude = (H, phi, dec) =>
        Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
    const siderealTime = (d, lw) => rad * (280.16 + 360.9856235 * d) - lw;

    function refraction(h) {
        const hh = h < 0 ? 0 : h;
        return 0.0002967 / Math.tan(hh + 0.00312536 / (hh + 0.08901179));
    }

    function sunCoords(d) {
        const M = rad * (357.5291 + 0.98560028 * d);
        const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
        const L = M + C + rad * 102.9372 + PI;
        return { dec: declination(L, 0), ra: rightAscension(L, 0) };
    }

    function moonCoords(d) {
        const L = rad * (218.316 + 13.176396 * d);
        const M = rad * (134.963 + 13.064993 * d);
        const F = rad * (93.272 + 13.22935 * d);
        const l = L + rad * 6.289 * Math.sin(M);
        const b = rad * 5.128 * Math.sin(F);
        return { ra: rightAscension(l, b), dec: declination(l, b), dist: 385001 - 20905 * Math.cos(M) };
    }

    /**
     * Moon position for a UTC timestamp. `azimuth` is measured from south,
     * positive towards west (radians); `altitude` is above the horizon (radians).
     */
    function moonPosition(ms, lat, lon) {
        const lw = rad * -lon;
        const phi = rad * lat;
        const d = toDays(ms);
        const c = moonCoords(d);
        const H = siderealTime(d, lw) - c.ra;
        let h = altitude(H, phi, c.dec);
        h += refraction(h);
        return { azimuth: azimuth(H, phi, c.dec), altitude: h, distance: c.dist };
    }

    /**
     * `fraction` lit (0..1) and `phase` (0 new, 0.25 first quarter, 0.5 full,
     * 0.75 last quarter).
     */
    function moonIllumination(ms) {
        const d = toDays(ms);
        const s = sunCoords(d);
        const m = moonCoords(d);
        const sdist = 149598000;
        const phi = Math.acos(
            Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra)
        );
        const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
        const angle = Math.atan2(
            Math.cos(s.dec) * Math.sin(s.ra - m.ra),
            Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra)
        );
        return {
            fraction: (1 + Math.cos(inc)) / 2,
            phase: 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / PI,
        };
    }

    function phaseName(phase) {
        const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
            "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
        return names[Math.round(phase * 8) % 8];
    }

    /**
     * Moonrise / moonset within the 24 h starting at `dayStartMs` (UTC ms of the
     * location's local midnight). Returns { rise, set } as UTC ms (either may be
     * missing), plus alwaysUp / alwaysDown when there is no crossing.
     */
    function moonTimes(dayStartMs, lat, lon) {
        const hc = 0.133 * rad;
        const alt = (hours) => moonPosition(dayStartMs + hours * 3600000, lat, lon).altitude - hc;
        let h0 = alt(0);
        let rise, set, ye = 0;
        for (let i = 1; i <= 24; i += 2) {
            const h1 = alt(i);
            const h2 = alt(i + 1);
            const a = (h0 + h2) / 2 - h1;
            const b = (h2 - h0) / 2;
            const xe = -b / (2 * a);
            ye = (a * xe + b) * xe + h1;
            const disc = b * b - 4 * a * h1;
            let roots = 0, x1 = 0, x2 = 0;
            if (disc >= 0) {
                const dx = Math.sqrt(disc) / (Math.abs(a) * 2);
                x1 = xe - dx;
                x2 = xe + dx;
                if (Math.abs(x1) <= 1) roots++;
                if (Math.abs(x2) <= 1) roots++;
                if (x1 < -1) x1 = x2;
            }
            if (roots === 1) {
                if (h0 < 0) rise = i + x1;
                else set = i + x1;
            } else if (roots === 2) {
                rise = i + (ye < 0 ? x2 : x1);
                set = i + (ye < 0 ? x1 : x2);
            }
            if (rise != null && set != null) break;
            h0 = h2;
        }
        const out = {};
        if (rise != null) out.rise = dayStartMs + rise * 3600000;
        if (set != null) out.set = dayStartMs + set * 3600000;
        if (rise == null && set == null) out[ye > 0 ? "alwaysUp" : "alwaysDown"] = true;
        return out;
    }

    const METEOR_SHOWERS = [
        { name: "Quadrantids", month: 1, peak: 4, halfWidth: 2, strength: 0.7 },
        { name: "Lyrids", month: 4, peak: 22, halfWidth: 2, strength: 0.6 },
        { name: "Eta Aquariids", month: 5, peak: 6, halfWidth: 3, strength: 0.65 },
        { name: "Perseids", month: 8, peak: 12, halfWidth: 4, strength: 1.0 },
        { name: "Orionids", month: 10, peak: 21, halfWidth: 3, strength: 0.65 },
        { name: "Leonids", month: 11, peak: 17, halfWidth: 2, strength: 0.7 },
        { name: "Geminids", month: 12, peak: 14, halfWidth: 3, strength: 1.0 },
    ];

    /**
     * Active annual meteor shower for a date (UTC or location-local Date),
     * or null when none is near peak. Returns { name, intensity } (0.25..1).
     */
    function meteorShower(date) {
        if (!date) return null;
        const m = date.getUTCMonth() + 1;
        const d = date.getUTCDate();
        for (const s of METEOR_SHOWERS) {
            if (s.month !== m) continue;
            const dist = Math.abs(d - s.peak);
            if (dist <= s.halfWidth) {
                const falloff = 1 - (dist / (s.halfWidth + 1)) * 0.7;
                return { name: s.name, intensity: Math.max(0.25, +(s.strength * falloff).toFixed(2)) };
            }
        }
        return null;
    }

    return { moonPosition, moonIllumination, moonTimes, phaseName, meteorShower };
});
