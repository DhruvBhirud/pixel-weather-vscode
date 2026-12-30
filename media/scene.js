// Pixel Weather — webview renderer.
// Draws a low-resolution procedural landscape onto a canvas that is scaled up
// with nearest-neighbour filtering. Weather is a set of continuous parameters
// (cloud, gloom, rain, snow, hail, thunder, fog, wind, rainbow, aurora) that
// ease toward the target derived from live data, so changes blend in instead
// of popping. Pure helpers live in shared.js (PW_SHARED) and astro.js (PW_ASTRO).
(function () {
    "use strict";

    const vscode = acquireVsCodeApi();
    const SH = window.PW_SHARED;
    const AS = window.PW_ASTRO;
    const canvas = document.getElementById("scene");
    const ctx = canvas.getContext("2d");
    const $ = (id) => document.getElementById(id);
    const DAY_MS = 86400000;

    // ---------- helpers ----------
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
    const tint = (a, t, s) => [
        a[0] * (1 - s + (s * t[0]) / 255),
        a[1] * (1 - s + (s * t[1]) / 255),
        a[2] * (1 - s + (s * t[2]) / 255),
    ];
    const rgb = (c) =>
        `rgb(${clamp(c[0] | 0, 0, 255)},${clamp(c[1] | 0, 0, 255)},${clamp(c[2] | 0, 0, 255)})`;
    const rgba = (c, a) =>
        `rgba(${clamp(c[0] | 0, 0, 255)},${clamp(c[1] | 0, 0, 255)},${clamp(c[2] | 0, 0, 255)},${clamp(a, 0, 1).toFixed(3)})`;
    const rand = (a, b) => a + Math.random() * (b - a);

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // ---------- state ----------
    let W = 0;
    let H = 0;
    let PS = 3;
    let settings = {
        pixelSize: 3, showInfo: true, forceWeather: "auto", forceTime: "auto",
        sky: "realistic", biome: "auto", prop: "auto", windUnits: "auto",
        motion: "auto", season: "auto", soundEnabled: false, soundVolume: 0.35,
        clock: false, clockFormat: "24h", party: false,
    };
    let detailsPinned = false;
    let data = null;
    let loading = false;
    let offline = false;
    let errorMsg = null;
    let initialized = false;
    let seedKey = "";

    const saved = vscode.getState() || {};
    let snowCover = saved.snowCover || 0;

    const KEYS = ["cloud", "gloom", "rain", "snow", "hail", "thunder", "fog", "drizzle", "icy", "wind", "rainbow", "aurora"];
    const ZERO = {
        cloud: 0.15, gloom: 0, rain: 0, snow: 0, hail: 0, thunder: 0, fog: 0,
        drizzle: 0, icy: 0, wind: 8, rainbow: 0, aurora: 0,
    };
    const cur = { ...ZERO };
    let target = { ...ZERO };

    // ---------- weather mapping ----------
    const TYPES = {
        clear: { cloud: 0.03 },
        "mainly-clear": { cloud: 0.2 },
        "partly-cloudy": { cloud: 0.5, gloom: 0.1 },
        overcast: { cloud: 0.95, gloom: 0.45 },
        fog: { cloud: 0.6, gloom: 0.25, fog: 0.9 },
        drizzle: { cloud: 0.85, gloom: 0.4, rain: 0.3, drizzle: 1 },
        "light-rain": { cloud: 0.85, gloom: 0.5, rain: 0.35 },
        rain: { cloud: 0.9, gloom: 0.6, rain: 0.65 },
        "heavy-rain": { cloud: 1, gloom: 0.8, rain: 1 },
        "light-snow": { cloud: 0.8, gloom: 0.25, snow: 0.3 },
        snow: { cloud: 0.85, gloom: 0.3, snow: 0.55 },
        "heavy-snow": { cloud: 1, gloom: 0.45, snow: 1 },
        thunderstorm: { cloud: 1, gloom: 0.95, rain: 0.85, thunder: 1 },
        hail: { cloud: 1, gloom: 0.85, rain: 0.35, hail: 0.8, thunder: 0.5 },
        // Preview-only types.
        rainbow: { cloud: 0.3, rainbow: 1 },
        aurora: { cloud: 0.05, aurora: 1 }, // a normal display
        "aurora-storm": { cloud: 0.03, aurora: 2 }, // a strong geomagnetic storm
    };
    const PRECIP_OR_FOG = new Set(["fog", "drizzle", "light-rain", "rain", "heavy-rain",
        "light-snow", "snow", "heavy-snow", "thunderstorm", "hail", "overcast"]);
    const RAINBOW_OK = new Set(["clear", "mainly-clear", "partly-cloudy"]);

    function isForced() {
        return settings.forceWeather && settings.forceWeather !== "auto";
    }

    function computeTarget() {
        const forced = isForced();
        const type = forced ? settings.forceWeather : data ? SH.typeForCode(data.code) : "partly-cloudy";
        const base = TYPES[type] || TYPES["partly-cloudy"];
        const t = { ...ZERO, gloom: 0, ...base };
        if (data && !forced) {
            const cc = clamp((data.cloudCover || 0) / 100, 0, 1);
            t.cloud = PRECIP_OR_FOG.has(type) ? Math.max(base.cloud, cc) : cc;
            if (data.visibility != null && data.visibility < 1500) {
                t.fog = Math.max(t.fog, (1 - data.visibility / 1500) * 0.9);
            }
            if ([56, 57, 66, 67].includes(data.code)) t.icy = 1;
            // Measured precipitation nudges intensity up for unusually heavy hours.
            if (t.rain > 0 && data.rain > 0) t.rain = clamp(Math.max(t.rain, data.rain / 6), 0, 1);
            if (t.snow > 0 && data.snowfall > 0) t.snow = clamp(Math.max(t.snow, data.snowfall / 3), 0, 1);
            // Sun after rain -> rainbow (still needs the sun up; checked when drawing).
            t.rainbow = data.recentRain && RAINBOW_OK.has(type) ? 1 : 0;
            t.aurora = SH.auroraLevel(data.aurora || 0, data.kp);
        }
        // Signed horizontal wind (km/h): meteorological direction is where it blows FROM.
        if (data) {
            const dir = ((data.windDir || 0) * Math.PI) / 180;
            let vx = -Math.sin(dir) * (data.windSpeed || 0);
            if (Math.abs(vx) < 2) vx = vx < 0 ? -2 : 2;
            t.wind = vx;
        } else {
            t.wind = 8;
        }
        if (forced && (type === "thunderstorm" || type === "heavy-rain")) {
            t.wind = Math.sign(t.wind) * Math.max(Math.abs(t.wind), 25);
        }
        return { type, t };
    }

    let currentType = "partly-cloudy";

    // ---------- motion ----------
    const reduceMq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    function motionMode() {
        const m = settings.motion || "auto";
        if (m !== "auto") return m;
        return reduceMq && reduceMq.matches ? "reduced" : "full";
    }

    // ---------- time of day ----------
    const PAL = {
        NIGHT: { top: [8, 12, 30], bot: [28, 36, 70], light: 0.32, tint: [120, 135, 210], star: 1 },
        DAWN: { top: [58, 66, 128], bot: [244, 160, 120], light: 0.72, tint: [255, 185, 160], star: 0.25 },
        DAY: { top: [62, 132, 214], bot: [168, 208, 242], light: 1, tint: [255, 255, 255], star: 0 },
        DUSK: { top: [52, 40, 104], bot: [250, 126, 84], light: 0.66, tint: [255, 165, 130], star: 0.2 },
    };
    function lerpPal(a, b, t) {
        return {
            top: mix(a.top, b.top, t),
            bot: mix(a.bot, b.bot, t),
            light: lerp(a.light, b.light, t),
            tint: mix(a.tint, b.tint, t),
            star: lerp(a.star, b.star, t),
        };
    }
    function parseHM(s) {
        if (!s) return NaN;
        const m = String(s).match(/T(\d{2}):(\d{2})/);
        return m ? +m[1] * 60 + +m[2] : NaN;
    }
    function utcOffsetMs() {
        return data ? data.utcOffset * 1000 : -new Date().getTimezoneOffset() * 60000;
    }
    function location() {
        return data && data.location ? data.location : { lat: 45, lon: 0 };
    }
    function timeState() {
        let sr = data ? parseHM(data.sunrise) : NaN;
        let ss = data ? parseHM(data.sunset) : NaN;
        if (!(sr < ss)) {
            sr = 390;
            ss = 1110;
        }
        let ft = settings.forceTime;
        // Previews that only make sense at a certain time pick it themselves.
        if (ft === "auto" && String(settings.forceWeather).startsWith("aurora")) ft = "night";
        if (ft === "auto" && settings.forceWeather === "rainbow") ft = "day";
        let m;
        switch (ft) {
            case "dawn": m = sr + 5; break;
            case "day": m = sr + (ss - sr) * 0.35; break;
            case "dusk": m = ss - 5; break;
            case "night": m = ((ss + sr + 1440) / 2) % 1440; break;
            default: {
                const now = new Date(Date.now() + utcOffsetMs());
                m = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
            }
        }
        // The UTC instant matching minute `m` of today at the location (for the moon).
        const off = utcOffsetMs();
        const dayStart = Math.floor((Date.now() + off) / DAY_MS) * DAY_MS - off;
        return { m, sr, ss, dayStart, ms: dayStart + m * 60000 };
    }
    function paletteAt(m, sr, ss) {
        const k = [
            [sr - 80, PAL.NIGHT], [sr - 10, PAL.DAWN], [sr + 70, PAL.DAY],
            [ss - 70, PAL.DAY], [ss + 10, PAL.DUSK], [ss + 80, PAL.NIGHT],
        ];
        if (m < k[0][0] || m >= k[5][0]) return PAL.NIGHT;
        for (let i = 0; i < 5; i++) {
            if (m < k[i + 1][0]) {
                const span = k[i + 1][0] - k[i][0] || 1;
                return lerpPal(k[i][1], k[i + 1][1], (m - k[i][0]) / span);
            }
        }
        return PAL.NIGHT;
    }

    function themeBg() {
        const cs = getComputedStyle(document.documentElement);
        const v = cs.getPropertyValue("--vscode-sideBar-background").trim() ||
            cs.getPropertyValue("--vscode-editor-background").trim();
        const m = v.match(/^#([0-9a-f]{6})/i);
        if (m) {
            const n = parseInt(m[1], 16);
            return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        }
        const r = v.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return r ? [+r[1], +r[2], +r[3]] : [30, 30, 34];
    }

    // ---------- seasons ----------
    const SEASONS = {
        spring: {
            hill: [70, 116, 62],
            trees: [[[104, 168, 84], [70, 126, 58]], [[232, 170, 200], [190, 120, 160]], [[96, 156, 76], [64, 118, 54]]],
            accents: [[255, 186, 214], [255, 236, 130], [250, 250, 250], [190, 160, 255]],
            rate: 0.4,
        },
        summer: {
            hill: [58, 100, 50],
            trees: [[[54, 118, 56], [36, 86, 42]], [[70, 132, 60], [46, 98, 44]]],
            accents: [[244, 222, 96], [250, 250, 250]],
            rate: 0.1,
        },
        autumn: {
            hill: [112, 94, 58],
            trees: [[[214, 124, 42], [168, 82, 34]], [[226, 182, 58], [176, 128, 40]], [[186, 64, 44], [132, 40, 34]]],
            accents: [[206, 140, 52], [170, 70, 40]],
            rate: 0.3,
        },
        winter: { hill: [84, 82, 80], trees: null, accents: [], rate: 0 },
    };
    function currentSeason() {
        if (settings.season && settings.season !== "auto") return settings.season;
        return SH.seasonFor(new Date(Date.now() + utcOffsetMs()), location().lat);
    }

    // ---------- retro palettes ----------
    const RETRO_PALETTES = {
        gameboy: [[15, 56, 15], [48, 98, 48], [139, 172, 15], [155, 188, 15]],
        pico8: [
            [0, 0, 0], [29, 43, 83], [126, 37, 83], [0, 135, 81],
            [171, 82, 54], [95, 87, 79], [194, 195, 199], [255, 241, 232],
            [255, 0, 77], [255, 163, 0], [255, 236, 39], [0, 228, 54],
            [41, 173, 255], [131, 118, 156], [255, 119, 168], [255, 204, 170],
        ],
        sakura: [
            [38, 28, 54], [82, 54, 92], [148, 90, 128], [218, 140, 168],
            [248, 196, 212], [255, 238, 244], [120, 138, 128], [186, 204, 174],
            [250, 224, 170], [116, 144, 186],
        ],
        nord: [
            [46, 52, 64], [59, 66, 82], [67, 76, 94], [76, 86, 106],
            [129, 161, 193], [136, 192, 208], [143, 188, 187], [216, 222, 233],
            [229, 233, 240], [236, 239, 244], [163, 190, 140], [235, 203, 139],
            [208, 135, 112], [191, 97, 106], [180, 142, 173],
        ],
    };
    const BAYER2 = [[0, 2], [3, 1]];

    function applyRetroPalette(name) {
        const pal = RETRO_PALETTES[name];
        if (!pal || W <= 0 || H <= 0) return;
        const img = ctx.getImageData(0, 0, W, H);
        const d = img.data;
        const isGB = name === "gameboy";
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const i = (y * W + x) * 4;
                if (d[i + 3] < 10) continue;
                const dither = isGB ? (BAYER2[y & 1][x & 1] - 1.5) * 6 : 0;
                const r = d[i] + dither, g = d[i + 1] + dither, b = d[i + 2] + dither;
                if (isGB) {
                    const lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);
                    const p = pal[Math.min(3, Math.floor(lum * 3.99))];
                    d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2];
                } else {
                    let best = pal[0], bestD = Infinity;
                    for (let k = 0; k < pal.length; k++) {
                        const p = pal[k];
                        const dist = (r - p[0]) * (r - p[0]) + (g - p[1]) * (g - p[1]) + (b - p[2]) * (b - p[2]);
                        if (dist < bestD) { bestD = dist; best = p; }
                    }
                    d[i] = best[0]; d[i + 1] = best[1]; d[i + 2] = best[2];
                }
            }
        }
        ctx.putImageData(img, 0, 0);
    }

    // ---------- biomes & cozy props ----------
    function currentBiome() {
        if (settings.biome && settings.biome !== "auto") return settings.biome;
        // Measured by the extension (elevation, climate, population); the coarse
        // latitude guess is only for when that could not be fetched.
        if (data && data.terrain && data.terrain.biome) return data.terrain.biome;
        const loc = location();
        return SH.biomeFor(loc.lat, loc.lon);
    }

    /** Tropical (no month below 18 °C): palms on the coast. Latitude guess when not measured. */
    function isTropical() {
        if (data && data.terrain && typeof data.terrain.tropical === "boolean") return data.terrain.tropical;
        return Math.abs(location().lat) < 23.5;
    }

    function currentProp() {
        const p = settings.prop || "auto";
        if (p !== "auto") return p;
        const b = currentBiome();
        if (b === "city") return "none";
        if (b === "desert" || b === "savanna" || b === "steppe" || b === "rainforest") return "tent";
        if (b === "coastal") return "none";
        if (b === "tundra" || b === "taiga") return "cabin";
        const loc = location();
        return (Math.abs(Math.round(loc.lat * 10 + loc.lon * 10)) % 3 === 0) ? "tent" : "cabin";
    }

    // ---------- biome looks ----------
    // Tree mix per biome: spacing (min, extra random), chance per slot, and the kind.
    const TREE_PLANS = {
        meadow: { step: [4, 10], p: 0.75, pick: (r) => (r < 0.5 ? "pine" : "broad") },
        coastal: { step: [4, 10], p: 0.75, pick: (r) => (r < 0.5 ? "pine" : "broad") },
        alpine: { step: [3, 7], p: 0.85, pick: (r) => (r < 0.92 ? "pine" : "broad") },
        rainforest: { step: [2, 4], p: 0.95, pick: (r) => (r < 0.72 ? "jungle" : "palm") },
        savanna: { step: [10, 22], p: 0.7, pick: (r) => (r < 0.6 ? "acacia" : "shrub") },
        steppe: { step: [8, 16], p: 0.55, pick: (r) => (r < 0.85 ? "shrub" : "rock") },
        mediterranean: { step: [5, 10], p: 0.75, pick: (r) => (r < 0.45 ? "cypress" : "olive") },
        taiga: { step: [2, 4], p: 0.92, pick: (r) => (r < 0.9 ? "pine" : "broad") },
        tundra: { step: [9, 18], p: 0.5, pick: (r) => (r < 0.55 ? "rock" : "shrub") },
    };
    // Height range in art pixels (scaled with the view for real trees).
    const TREE_SIZES = {
        broad: [3, 6], pine: [3, 6], jungle: [5, 9], palm: [5, 8], acacia: [4, 6],
        cypress: [5, 8], olive: [3, 5], shrub: [1, 2], rock: [1, 2],
    };
    // Evergreen leaf colours [light, dark]; seasonal trees use SEASONS instead.
    const LEAVES = {
        jungle: [[[40, 120, 52], [24, 86, 38]], [[58, 142, 62], [34, 102, 44]], [[30, 104, 60], [18, 74, 42]]],
        palm: [[[78, 156, 70], [48, 112, 48]]],
        acacia: [[[112, 134, 58], [80, 100, 40]]],
        cypress: [[[38, 72, 46], [24, 52, 32]]],
        olive: [[[132, 146, 104], [98, 110, 76]]],
    };
    // Ground colours: [back, back rim, front, front rim, hill]; hill may differ by season.
    const BIOME_GROUND = {
        rainforest: { back: [70, 110, 96], backRim: [110, 150, 130], front: [42, 92, 60], frontRim: [70, 130, 80], hill: () => [44, 104, 48] },
        savanna: { back: [150, 128, 104], backRim: [190, 166, 130], front: [130, 104, 74], frontRim: [170, 140, 100], hill: () => [176, 150, 78] },
        steppe: { back: [134, 138, 150], backRim: [180, 184, 196], front: [120, 116, 92], frontRim: [160, 154, 118], hill: (s) => (s === "winter" ? [120, 112, 92] : s === "spring" ? [118, 140, 72] : [150, 146, 86]) },
        taiga: { back: [96, 112, 134], backRim: [156, 170, 192], front: [56, 70, 74], frontRim: [96, 110, 112], hill: (s) => (s === "winter" ? [88, 92, 98] : [50, 78, 52]) },
        tundra: { back: [150, 164, 186], backRim: [214, 224, 238], front: [104, 100, 90], frontRim: [146, 140, 124], hill: (s) => (s === "summer" ? [104, 116, 76] : [112, 108, 88]) },
        mediterranean: { back: [140, 146, 164], backRim: [190, 196, 212], front: [128, 118, 84], frontRim: [170, 156, 110], hill: (s) => (s === "summer" || s === "autumn" ? [150, 136, 76] : [84, 118, 62]) },
    };
    // Small ground details: flowers, dry grass, lichen. Replaces the season's flowers.
    const BIOME_ACCENTS = {
        rainforest: { accents: [[220, 60, 60], [250, 170, 40], [240, 90, 160]], rate: 0.15 },
        savanna: { accents: [[214, 190, 110], [190, 160, 80]], rate: 0.35 },
        steppe: { accents: [[190, 180, 110], [170, 160, 96], [220, 210, 150]], rate: 0.3 },
        tundra: { accents: [[200, 90, 70], [230, 230, 220], [150, 150, 140]], rate: 0.25 },
        taiga: { accents: [[120, 80, 140], [236, 236, 230]], rate: 0.08 },
        mediterranean: { accents: [[180, 120, 210], [250, 226, 110]], rate: 0.15 },
    };

    // ---------- terrain ----------
    let back = [], front = [], hills = [], stars = [], trees = [], accents = [];
    let buildings = [], cacti = [], puddles = [], prop = null;
    let farLights = [], lamps = [], cars = [];
    let smoke = [], fireflies = [];
    let backMax = 1, frontMax = 1;
    let waterY = 0;

    function ridge(rnd, spacing, minH, maxH, sMin, sMax, jitter) {
        const count = Math.max(2, Math.round(W / spacing)) + 2;
        const step = W / (count - 2);
        const peaks = [];
        for (let i = 0; i < count; i++) {
            peaks.push({ x: (i - 1 + rnd()) * step, h: lerp(minH, maxH, rnd()), s: lerp(sMin, sMax, rnd()) });
        }
        const arr = new Array(W).fill(0);
        for (let x = 0; x < W; x++) {
            let h = 0;
            for (const p of peaks) {
                const v = p.h - Math.abs(x - p.x) * p.s;
                if (v > h) h = v;
            }
            arr[x] = h;
        }
        // Jitter in 2-column steps gives the chunky stair-stepped silhouette.
        for (let x = 0; x < W; x += 2) {
            const j = Math.round((rnd() - 0.5) * jitter);
            arr[x] += j;
            if (x + 1 < W) arr[x + 1] += j;
        }
        return arr.map((v) => Math.max(0, Math.round(v)));
    }

    function genTerrain() {
        const loc = location();
        const biome = currentBiome();
        const seed = Math.round(loc.lat * 1000) * 31 + Math.round(loc.lon * 1000);
        const rnd = mulberry32(seed);
        if (biome === "desert") {
            back = ridge(rnd, 32, H * 0.2, H * 0.36, 0.32, 0.55, 1);
            front = ridge(rnd, 24, H * 0.14, H * 0.26, 0.26, 0.48, 1);
        } else if (biome === "alpine") {
            back = ridge(rnd, 20, H * 0.4, H * 0.64, 0.75, 1.35, 2);
            front = ridge(rnd, 16, H * 0.24, H * 0.44, 0.65, 1.15, 2);
        } else if (biome === "coastal") {
            back = ridge(rnd, 28, H * 0.18, H * 0.34, 0.45, 0.8, 1);
            front = ridge(rnd, 22, H * 0.12, H * 0.22, 0.35, 0.65, 1);
            // Flatten right side into open ocean.
            for (let x = Math.floor(W * 0.45); x < W; x++) {
                const fade = clamp(1 - (x - W * 0.45) / (W * 0.22), 0, 1);
                back[x] = Math.round(back[x] * fade);
                front[x] = Math.round(front[x] * fade);
            }
        } else if (biome === "rainforest") {
            back = ridge(rnd, 24, H * 0.3, H * 0.5, 0.5, 0.95, 2);
            front = ridge(rnd, 18, H * 0.2, H * 0.34, 0.45, 0.9, 2);
        } else if (biome === "savanna") {
            // Low distant hills with flat tops, like kopjes and mesas.
            back = ridge(rnd, 40, H * 0.1, H * 0.26, 0.25, 0.45, 1).map((v) => Math.min(v, Math.round(H * 0.18)));
            front = ridge(rnd, 30, H * 0.06, H * 0.14, 0.2, 0.4, 1);
        } else if (biome === "steppe") {
            back = ridge(rnd, 36, H * 0.12, H * 0.24, 0.3, 0.55, 1);
            front = ridge(rnd, 28, H * 0.06, H * 0.14, 0.25, 0.45, 1);
        } else if (biome === "taiga") {
            back = ridge(rnd, 26, H * 0.2, H * 0.36, 0.5, 0.9, 2);
            front = ridge(rnd, 20, H * 0.12, H * 0.24, 0.45, 0.85, 2);
        } else if (biome === "city") {
            // A hazy far skyline stands in for hills; the near towers are drawn live.
            back = new Array(W).fill(0);
            for (let x = 0; x < W;) {
                const w = 3 + Math.floor(rnd() * 6);
                const h = Math.round(lerp(H * 0.24, H * 0.52, rnd()));
                for (let i = 0; i < w && x + i < W; i++) back[x + i] = h;
                if (rnd() < 0.2 && x + (w >> 1) < W) back[x + (w >> 1)] += 2 + Math.floor(rnd() * 4);
                x += w;
            }
            front = new Array(W).fill(0);
        } else if (biome === "tundra") {
            // Icy mountains far off over a flat, open plain.
            back = ridge(rnd, 22, H * 0.22, H * 0.42, 0.7, 1.2, 2);
            front = ridge(rnd, 30, H * 0.05, H * 0.11, 0.25, 0.45, 1);
        } else {
            // meadow and mediterranean
            back = ridge(rnd, 26, H * 0.32, H * 0.55, 0.55, 1.1, 2);
            front = ridge(rnd, 18, H * 0.18, H * 0.36, 0.5, 1.0, 2);
        }
        const f1 = lerp(0.04, 0.09, rnd()), f2 = lerp(0.12, 0.2, rnd());
        const p1 = rnd() * 6, p2 = rnd() * 6;
        const hb = Math.max(2, H * (biome === "coastal" ? 0.11 : 0.09));
        waterY = biome === "coastal" ? Math.round(H - hb * 0.78) : 0;
        hills = new Array(W);
        for (let x = 0; x < W; x++) {
            if (biome === "coastal" && x > W * 0.42) {
                const shore = clamp((x - W * 0.42) / (W * 0.12), 0, 1);
                const landH = hb + Math.sin(x * f1 + p1) * H * 0.02;
                hills[x] = Math.max(1, Math.round(lerp(landH, H - waterY, shore)));
            } else if (biome === "city") {
                hills[x] = Math.round(hb); // a level street
            } else {
                hills[x] = Math.max(1, Math.round(hb + Math.sin(x * f1 + p1) * H * (biome === "desert" ? 0.04 : 0.03) + Math.sin(x * f2 + p2) * H * 0.015));
            }
        }
        backMax = Math.max(1, ...back);
        frontMax = Math.max(1, ...front);
        stars = [];
        const n = Math.round((W * H) / 90);
        for (let i = 0; i < n; i++) {
            stars.push({ x: Math.floor(rnd() * W), y: Math.floor(rnd() * H * 0.6), ph: rnd() * 6.28, b: 0.4 + rnd() * 0.6 });
        }

        // Biome-specific structures: city skyline & desert cacti.
        buildings = []; farLights = []; lamps = []; cars = [];
        if (biome === "city") {
            const ground = H - Math.round(hb);
            let bx = -2;
            while (bx < W) {
                const bw = 5 + Math.floor(rnd() * 9);
                const bh = Math.round(lerp(H * 0.2, H * 0.5, Math.pow(rnd(), 1.2)));
                const facade = Math.floor(rnd() * CITY_FACADES.length);
                const glass = CITY_FACADES[facade].glass;
                const r = rnd();
                const style = bh > H * 0.36 && r < 0.3 ? "spire" : r < 0.55 ? "stepped" : r < 0.7 && bw >= 7 ? "slant" : "flat";
                // Glass towers read as continuous bands; masonry as punched windows.
                const wins = [];
                for (let wy = 2; wy < bh - 2; wy += glass ? 2 : 3) {
                    for (let wx = 1; wx < bw - 1; wx += glass ? 1 : 2) {
                        wins.push({ wx, wy, ph: rnd() * 6.28, on: rnd(), warm: rnd() < 0.72, tv: rnd() < 0.05 });
                    }
                }
                buildings.push({
                    x: bx, w: bw, h: bh, facade, glass, style, wins, flip: false,
                    inset: bw >= 8 ? 2 : 1, step: 2 + Math.floor(rnd() * 4),
                    ant: style === "flat" && rnd() < 0.4 ? 2 + Math.floor(rnd() * 4) : 0,
                    tank: style === "flat" && bw >= 7 && rnd() < 0.45 ? 1 + Math.floor(rnd() * (bw - 5)) : -1,
                    ac: style !== "spire" && rnd() < 0.5 ? 1 + Math.floor(rnd() * (bw - 3)) : -1,
                });
                bx += bw + Math.floor(rnd() * 3);
            }
            // Lit windows in the far skyline, a dot every few rows.
            for (let x = 0; x < W; x += 2) {
                for (let y = H - back[x] + 2; y < ground - 1; y += 3) {
                    if (rnd() < 0.16) farLights.push({ x, y, on: rnd(), warm: rnd() < 0.7 });
                }
            }
            for (let x = 8 + Math.floor(rnd() * 10); x < W - 2; x += 22 + Math.floor(rnd() * 8)) lamps.push(x);
            const nCars = Math.max(2, Math.round(W / 40));
            for (let i = 0; i < nCars; i++) {
                const lane = i % 2;
                cars.push({
                    x0: rnd() * (W + 16), lane, len: rnd() < 0.12 ? 7 : 4 + Math.floor(rnd() * 2),
                    v: (lane ? 1 : -1) * (9 + rnd() * 9), col: CAR_COLOURS[Math.floor(rnd() * CAR_COLOURS.length)],
                });
            }
        }
        cacti = [];
        if (biome === "desert") {
            for (let x = 5; x < W - 5; x += 10 + Math.floor(rnd() * 14)) {
                if (rnd() < 0.7) cacti.push({ x, h: 4 + Math.floor(rnd() * 4), left: rnd() < 0.85, right: rnd() < 0.85 });
            }
        }

        trees = [];
        if (biome !== "desert" && biome !== "city") {
            const scale = clamp(H / 60, 0.7, 1.6);
            const plan = TREE_PLANS[biome] || TREE_PLANS.meadow;
            const palms = biome === "coastal" && isTropical();
            const xEnd = biome === "coastal" ? Math.floor(W * 0.4) : W - 2;
            for (let x = 2 + Math.floor(rnd() * 6); x < xEnd; x += plan.step[0] + Math.floor(rnd() * plan.step[1])) {
                if (rnd() >= plan.p) continue;
                const kind = palms ? (rnd() < 0.8 ? "palm" : "broad") : plan.pick(rnd());
                const [lo, hi] = TREE_SIZES[kind] || TREE_SIZES.broad;
                trees.push({ x, h: Math.max(1, Math.round(lerp(lo, hi, rnd()) * (lo > 2 ? scale : 1))), kind, pine: kind === "pine", ph: rnd() * 6.28, k: rnd(), shake: 0 });
            }
        }

        accents = [];
        for (let x = 0; x < W; x++) {
            if (biome === "coastal" && x > W * 0.44) continue;
            if (rnd() < 0.35) accents.push({ x, dy: Math.floor(rnd() * 2), k: rnd(), c: rnd() });
        }

        // Puddles on flat-ish land columns.
        puddles = [];
        if (biome !== "desert" && biome !== "coastal") {
            for (let x = 8; x < W - 10; x += 18 + Math.floor(rnd() * 22)) {
                if (rnd() < 0.7) puddles.push({ x, w: 3 + Math.floor(rnd() * 4), ripple: 0 });
            }
        }

        // Cozy foreground prop (cabin or tent).
        const pk = currentProp();
        if (pk === "none" || W < 28) {
            prop = null;
        } else {
            const px = Math.round(clamp(lerp(W * 0.2, W * 0.42, rnd()), 10, W - 12));
            prop = { kind: pk, x: px };
        }
        smoke = [];
        fireflies = [];

        snowClear = new Float32Array(W);
        fogClear = new Float32Array(W);
        terrainKey = "";
    }

    // ---------- interaction state ----------
    // 0..1 per column: how much ground snow / fog the user (or a companion) has swept away.
    let snowClear = new Float32Array(0);
    let fogClear = new Float32Array(0);
    let snowClearVer = 0; // bumps when snowClear changes, so the cached terrain redraws
    // Pointer in art pixels; velocity in art px/s (smoothed, decays when still).
    const pointer = { x: -1, y: -1, vx: 0, vy: 0, active: false, down: false, t: 0 };
    let bits = []; // leaves, petals, sparkles, splashes and puffs from interactions
    let showers = []; // short local showers from clicked clouds
    let lastSun = null;
    let lastMoon = null;

    function clearSnowAt(x, r, amount) {
        if (!snowClear.length || snowCover < 0.05) return;
        let changed = false;
        for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(W - 1, Math.ceil(x + r)); i++) {
            const v = Math.min(1, snowClear[i] + amount * (1 - Math.abs(i - x) / (r + 1)));
            if (v - snowClear[i] > 0.01) { snowClear[i] = v; changed = true; }
        }
        if (changed) snowClearVer++;
    }

    function spawnBits(x, y, n, colors, o) {
        for (let i = 0; i < n && bits.length < 600; i++) {
            const life = (o.life || 1) * rand(0.7, 1.2);
            bits.push({
                x: x + rand(-1, 1), y: y + rand(-1, 1),
                vx: rand(-o.sp, o.sp), vy: rand(-(o.up || 0), (o.sp || 0) * 0.3),
                g: o.g || 0, drag: o.drag || 0.5, sway: o.sway || 0, ph: rand(0, 6.28),
                life, max: life, c: colors[Math.floor(Math.random() * colors.length)], land: !!o.land,
            });
        }
    }

    const tCanvas = document.createElement("canvas");
    const tctx = tCanvas.getContext("2d");
    let terrainKey = "";

    function renderTerrain(env) {
        const biome = currentBiome();
        const key = [W, H, Math.round(env.light * 40), Math.round(snowCover * 30), Math.round(env.gloomAmt * 10),
            Math.round(cur.fog * 10), env.skyBot.map((v) => v >> 3).join("."), env.tint.map((v) => v >> 3).join("."),
            env.season, biome, snowClearVer].join("|");
        if (key === terrainKey) return;
        terrainKey = key;
        tCanvas.width = W;
        tCanvas.height = H;
        tctx.clearRect(0, 0, W, H);

        const L = env.light;
        const fogC = mul([190, 195, 200], 0.4 + 0.6 * L);
        const prep = (c, aerial, fogK) => {
            let o = tint(mul(c, L), env.tint, 0.55);
            o = mix(o, env.skyBot, aerial);
            return mix(o, fogC, cur.fog * fogK);
        };
        const capBase = env.tempC > 18 ? 0.93 : env.tempC > 8 ? 0.84 : 0.74;
        const S = SEASONS[env.season] || SEASONS.summer;
        let backBase = [128, 140, 166], backRim = [184, 194, 214];
        let frontBase = [84, 94, 116], frontRim = [128, 138, 160];
        let hillBase = S.hill;
        if (biome === "desert") {
            backBase = [194, 146, 98]; backRim = [228, 184, 130];
            frontBase = [174, 120, 72]; frontRim = [214, 162, 102];
            hillBase = [198, 148, 86];
        } else if (biome === "alpine") {
            backBase = [110, 126, 152]; backRim = [178, 194, 218];
            frontBase = [70, 82, 102]; frontRim = [122, 136, 158];
            hillBase = env.season === "winter" ? [88, 92, 98] : [52, 86, 56];
        } else if (biome === "city") {
            backBase = [112, 122, 146]; backRim = [146, 156, 178];
            frontBase = [56, 60, 76]; frontRim = [92, 98, 114];
            hillBase = [112, 110, 108];
        } else if (BIOME_GROUND[biome]) {
            const g = BIOME_GROUND[biome];
            backBase = g.back; backRim = g.backRim;
            frontBase = g.front; frontRim = g.frontRim;
            hillBase = g.hill(env.season);
        }
        // Tropical hills never hold snow; the tundra's far mountains are white well down.
        const noCaps = biome === "desert" || biome === "city" || biome === "rainforest" || biome === "savanna";
        const capDrop = biome === "alpine" ? 0.25 : biome === "tundra" ? 0.35 : 0;
        const layers = [
            { h: back, base: backBase, rim: backRim, snow: [238, 242, 250], aerial: 0.35, fog: 0.55, cap: noCaps ? Infinity - 1 : backMax * (capBase - capDrop - 0.4 * snowCover) },
            { h: front, base: frontBase, rim: frontRim, snow: [226, 232, 242], aerial: 0.14, fog: 0.4, cap: noCaps ? Infinity - 1 : frontMax * (capBase + 0.04 - capDrop * 0.8 - 0.5 * snowCover) },
            { h: hills, base: hillBase, rim: mul(hillBase, 1.32), snow: [220, 226, 236], aerial: 0, fog: 0.22, cap: Infinity },
        ];
        for (const ly of layers) {
            const base = prep(ly.base, ly.aerial, ly.fog);
            const cols = {
                up: rgb(mul(base, 1.1)), down: rgb(mul(base, 0.86)), flat: rgb(base),
                rim: rgb(prep(ly.rim, ly.aerial, ly.fog)),
                snow: rgb(prep(ly.snow, ly.aerial * 0.6, ly.fog)),
                snowShade: rgb(mul(prep(ly.snow, ly.aerial * 0.6, ly.fog), 0.86)),
            };
            const hs = ly.h;
            const isHills = ly.cap === Infinity;
            for (let x = 0; x < W; x++) {
                // Ground snow on the hills, minus what has been swept away.
                const groundSnow = isHills && biome !== "desert" && !(biome === "coastal" && x > W * 0.44)
                    ? Math.round(snowCover * 3 * (1 - (snowClear[x] || 0))) : 0;
                const h = hs[x];
                if (h <= 0) continue;
                const top = H - h;
                // Slope over a wider window so the 2-column jitter doesn't stripe the faces.
                const slope = hs[Math.min(W - 1, x + 3)] - hs[Math.max(0, x - 3)];
                const face = biome === "city" ? "flat" : slope > 1 ? "up" : slope < -1 ? "down" : "flat";
                tctx.fillStyle = cols[face];
                tctx.fillRect(x, top, 1, h);
                let snowDepth = 0;
                if (ly.cap < Infinity - 1 && h > ly.cap) snowDepth = Math.min(h, Math.round(h - ly.cap) + (x & 1));
                if (groundSnow > 0) snowDepth = groundSnow;
                if (snowDepth > 0) {
                    tctx.fillStyle = face === "down" ? cols.snowShade : cols.snow;
                    tctx.fillRect(x, top, 1, snowDepth);
                }
                tctx.fillStyle = snowDepth > 0 ? cols.snow : cols.rim;
                tctx.fillRect(x, top, 1, 1);
            }
        }
        // Flowers / fallen leaves on the hills, hidden under snow.
        const AC = BIOME_ACCENTS[biome] || S;
        if (AC.accents.length && biome !== "desert" && biome !== "city") {
            const accentCols = AC.accents.map((c) => rgb(prep(c, 0, 0.22)));
            for (const a of accents) {
                if (a.k >= AC.rate) continue;
                if (snowCover * (1 - (snowClear[a.x] || 0)) > 0.2) continue; // still under snow
                tctx.fillStyle = accentCols[Math.floor(a.c * accentCols.length)];
                tctx.fillRect(a.x, H - hills[a.x] + 1 + a.dy, 1, 1);
            }
        }
    }

    // City facade bases, before light, tint and fog.
    const CITY_FACADES = [
        { c: [150, 150, 156] },             // concrete
        { c: [176, 152, 122] },             // sandstone
        { c: [140, 88, 72] },               // brick
        { c: [84, 120, 152], glass: true }, // blue glass
        { c: [78, 84, 100] },               // dark steel
        { c: [92, 130, 124], glass: true }, // green glass
    ];
    const CAR_COLOURS = [[198, 54, 48], [232, 196, 72], [70, 110, 190], [220, 222, 226], [52, 56, 64], [86, 150, 96]];

    /** Building under an art pixel, or null. */
    function buildingAt(x, y) {
        const ground = H - (hills[0] || 0);
        for (const b of buildings) {
            if (x >= b.x && x < b.x + b.w && y >= ground - b.h - 2 && y < ground) return b;
        }
        return null;
    }

    function drawCity(env, sun) {
        if (!buildings.length) return;
        const L = env.light;
        // Lights come on from golden hour, and on a dark stormy day too.
        const nightOn = clamp((0.85 - L) / 0.45, 0, 1);
        const dayOn = 1 - nightOn;
        const fogK = cur.fog * 0.35;
        const fogC = [190, 195, 200];
        const shade = (c, k = 1) => mix(tint(mul(c, L * k), env.tint, 0.55), fogC, fogK);
        const ground = H - (hills[0] || 0);
        const time2 = time;

        // Light pollution: a warm glow over the skyline, stronger under cloud.
        const glowOn = Math.min(nightOn, env.star * 1.5);
        if (glowOn > 0.02 && settings.sky !== "theme") {
            const glowA = glowOn * (0.14 + 0.22 * cur.cloud) * (1 - cur.fog * 0.5);
            const g = ctx.createLinearGradient(0, ground - H * 0.7, 0, ground);
            g.addColorStop(0, "rgba(255,150,80,0)");
            g.addColorStop(1, `rgba(255,160,90,${glowA.toFixed(3)})`);
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, ground);
        }
        // Windows in the far skyline.
        if (nightOn > 0.05) {
            const a = nightOn * 0.5 * (1 - cur.fog * 0.85);
            const warm = rgba([255, 214, 140], a), cool = rgba([190, 220, 255], a);
            for (const f of farLights) {
                if (f.on > nightOn) continue;
                ctx.fillStyle = f.warm ? warm : cool;
                ctx.fillRect(f.x, f.y, 1, 1);
            }
        }

        const snowy = snowCover > 0.15;
        const snowC = rgb(shade([236, 240, 248]));
        const beacons = [];
        for (const b of buildings) {
            const top = ground - b.h;
            const base = CITY_FACADES[b.facade].c;
            const bodyC = shade(base);
            const body = rgb(bodyC);
            const litC = rgb(shade(mix(base, [255, 240, 210], 0.3), 1.12));
            const darkC = rgb(shade(base, 0.68));
            const rimC = rgb(shade(mix(base, [236, 238, 242], 0.35), 1.08));
            const roofs = []; // [x, y, w] rows that can hold snow

            // Crown above the main body.
            ctx.fillStyle = body;
            const cx = b.x + (b.w >> 1);
            if (b.style === "stepped") {
                ctx.fillRect(b.x + b.inset, top - b.step, b.w - 2 * b.inset, b.step);
                roofs.push([b.x + b.inset, top - b.step, b.w - 2 * b.inset]);
                roofs.push([b.x, top, b.inset], [b.x + b.w - b.inset, top, b.inset]);
            } else if (b.style === "spire") {
                const w1 = Math.max(1, b.w - 2), w2 = Math.max(1, b.w - 4);
                ctx.fillRect(b.x + 1, top - 2, w1, 2);
                ctx.fillRect(b.x + 2, top - 4, w2, 2);
                ctx.fillStyle = darkC;
                ctx.fillRect(cx, top - 9, 1, 5);
                beacons.push([cx, top - 9]);
                roofs.push([b.x + 2, top - 4, w2]);
            } else if (b.style === "slant") {
                for (let i = 0; i < b.w; i++) {
                    const extra = Math.floor(i * 0.5);
                    if (extra) ctx.fillRect(b.x + i, top - extra, 1, extra);
                }
            } else {
                roofs.push([b.x, top, b.w]);
            }
            ctx.fillStyle = body;
            ctx.fillRect(b.x, top, b.w, b.h);
            // The face toward the sun is lit, the other in shade; at night just depth.
            const leftLit = sun ? sun.x < b.x + b.w / 2 : false;
            if (sun && dayOn > 0.25) {
                ctx.fillStyle = litC;
                ctx.fillRect(leftLit ? b.x : b.x + b.w - 1, top, 1, b.h);
            }
            ctx.fillStyle = darkC;
            ctx.fillRect(sun && dayOn > 0.25 && !leftLit ? b.x : b.x + b.w - 1, top, 1, b.h);
            ctx.fillStyle = rimC;
            if (b.style !== "slant") ctx.fillRect(b.x, top, b.w, 1);

            // Windows: sky reflections by day, lights that come on one by one at dusk.
            const unlit = rgb(mix(
                b.glass ? mix(bodyC, env.skyBot, 0.55) : mix(mul(bodyC, 0.5), env.skyBot, 0.3),
                mul(bodyC, 0.55), nightOn));
            const glint = rgb(mix(env.skyBot, [255, 255, 255], 0.55));
            const glintOn = b.glass && sun && dayOn > 0.5;
            for (const w of b.wins) {
                const x = b.x + w.wx, y = top + w.wy;
                if (x < 0 || x >= W) continue;
                // Glass towers light fewer panes, or their bands would turn into solid slabs.
                let on = nightOn > 0.05 && w.on < nightOn * (b.glass ? 0.4 : 0.66) && Math.sin(time2 * 0.04 + w.ph * 11) > -0.8;
                if (b.flip) on = !on;
                if (on) {
                    const glow = Math.max(nightOn, 0.6);
                    if (w.tv) {
                        const fl = 0.55 + 0.45 * Math.abs(Math.sin(time2 * 7 + w.ph * 3) * Math.sin(time2 * 2.3 + w.ph));
                        ctx.fillStyle = rgba([150, 190, 255], glow * fl);
                    } else {
                        const fl = 0.85 + 0.15 * Math.sin(time2 * 0.5 + w.ph);
                        ctx.fillStyle = rgba(w.warm ? [255, 220, 130] : [200, 228, 255], glow * fl);
                    }
                } else if (glintOn && (w.wx + w.wy) % 7 === 0) {
                    ctx.fillStyle = glint;
                } else {
                    ctx.fillStyle = unlit;
                }
                ctx.fillRect(x, y, 1, 1);
            }

            // Roof gear.
            if (b.ant > 0) {
                ctx.fillStyle = darkC;
                ctx.fillRect(cx, top - b.ant, 1, b.ant);
                beacons.push([cx, top - b.ant]);
            }
            if (b.tank >= 0) {
                const tx = b.x + b.tank;
                ctx.fillStyle = rgb(shade([110, 80, 58]));
                ctx.fillRect(tx, top - 3, 3, 2);
                ctx.fillStyle = rgb(shade([70, 52, 40]));
                ctx.fillRect(tx, top - 4, 3, 1);
                ctx.fillRect(tx, top - 1, 1, 1);
                ctx.fillRect(tx + 2, top - 1, 1, 1);
                roofs.push([tx, top - 4, 3]);
            }
            if (b.ac >= 0) {
                ctx.fillStyle = rgb(shade([132, 136, 142]));
                ctx.fillRect(b.x + b.ac, top - 1, 2, 1);
            }
            if (snowy) {
                ctx.fillStyle = snowC;
                for (const [rx, ry, rw] of roofs) ctx.fillRect(rx, ry, rw, 1);
            }
        }
        // Aviation lights: red blinks at night, a faint white strobe by day.
        for (const [x, y] of beacons) {
            const blink = Math.sin(time2 * 2.5 + x * 0.7) > 0.3;
            if (!blink) continue;
            ctx.fillStyle = nightOn > 0.2 ? "rgb(255,70,70)" : `rgba(255,255,255,${(0.7 * dayOn).toFixed(2)})`;
            ctx.fillRect(x, y, 1, 1);
        }

        drawStreet(env, shade, nightOn, ground);
    }

    /** Sidewalk, road, street lamps and traffic in front of the towers. */
    function drawStreet(env, shade, nightOn, ground) {
        const roadY = ground + 2;
        const n = H - roadY;
        ctx.fillStyle = rgb(shade([156, 154, 148]));
        ctx.fillRect(0, ground, W, 1);
        ctx.fillStyle = rgb(shade([112, 110, 108]));
        ctx.fillRect(0, ground + 1, W, 1);
        if (n > 0) {
            ctx.fillStyle = rgb(shade([58, 60, 66]));
            ctx.fillRect(0, roadY, W, n);
        }
        const twoLanes = n >= 5;
        const laneY = (lane) => (twoLanes ? roadY + (lane ? 3 : 0) : roadY);
        if (twoLanes) {
            ctx.fillStyle = rgb(shade([214, 200, 140]));
            for (let x = 1; x < W; x += 6) ctx.fillRect(x, roadY + 2, 3, 1);
        }
        const wet = clamp(cur.rain * 2 + (data && data.recentRain ? 0.55 : 0), 0, 1);

        // Lamps: pole, arm, and at night a cone of light and a pool on the pavement.
        const lampH = Math.max(4, Math.round(H * 0.08));
        const pole = rgb(shade([60, 64, 72]));
        for (const x of lamps) {
            const top = ground - lampH;
            ctx.fillStyle = pole;
            ctx.fillRect(x, top, 1, lampH);
            ctx.fillRect(x + 1, top, 1, 1);
            if (nightOn > 0.1) {
                ctx.fillStyle = rgba([255, 214, 140], nightOn);
                ctx.fillRect(x + 1, top, 1, 1);
                ctx.fillStyle = rgba([255, 214, 140], nightOn * 0.04);
                for (let k = 1; k < lampH; k++) ctx.fillRect(x + 1 - (k >> 1), top + k, 1 + (k >> 1) * 2, 1);
                ctx.fillStyle = rgba([255, 214, 140], nightOn * 0.35);
                ctx.fillRect(x - 1, ground, 5, 1);
                ctx.fillStyle = rgba([255, 214, 140], nightOn * 0.15);
                ctx.fillRect(x - 2, ground + 1, 7, 1);
                if (wet > 0.1 && n > 0) {
                    ctx.fillStyle = rgba([255, 214, 140], nightOn * wet * 0.3);
                    ctx.fillRect(x + 1, roadY, 1, n);
                }
            }
        }

        // Traffic: two lanes, left-bound on top; headlights and tail-lights at night.
        if (n < 2) return;
        const span = W + 16;
        for (const c of cars) {
            if (!twoLanes && c.lane) continue;
            const x = Math.round((((c.x0 + c.v * time) % span) + span) % span) - 8;
            const y = laneY(c.lane);
            const dir = c.v > 0 ? 1 : -1;
            const bodyC = shade(c.col, nightOn > 0.5 ? 0.8 : 1);
            ctx.fillStyle = rgb(bodyC);
            ctx.fillRect(x, y + 1, c.len, 1);
            ctx.fillRect(x + 1, y, c.len - 2, 1);
            ctx.fillStyle = rgb(mix(env.skyBot, bodyC, 0.3));
            ctx.fillRect(dir > 0 ? x + c.len - 2 : x + 1, y, 1, 1);
            if (nightOn > 0.15) {
                const front = dir > 0 ? x + c.len - 1 : x;
                const back = dir > 0 ? x : x + c.len - 1;
                ctx.fillStyle = rgba([255, 246, 210], nightOn);
                ctx.fillRect(front, y + 1, 1, 1);
                ctx.fillStyle = rgba([255, 240, 190], nightOn * 0.22);
                ctx.fillRect(dir > 0 ? front + 1 : front - 4, y + 1, 4, 1);
                ctx.fillStyle = rgba([255, 50, 40], nightOn * 0.9);
                ctx.fillRect(back, y + 1, 1, 1);
                if (wet > 0.1 && y + 2 < H) {
                    ctx.fillStyle = rgba([255, 240, 190], nightOn * wet * 0.25);
                    ctx.fillRect(front, y + 2, 1, 1);
                }
            }
        }
    }

    function drawCacti(env) {
        if (!cacti.length) return;
        const c1 = rgb(mix(tint(mul([78, 128, 66], env.light), env.tint, 0.55), [190, 195, 200], cur.fog * 0.2));
        const c2 = rgb(mix(tint(mul([54, 96, 48], env.light), env.tint, 0.55), [190, 195, 200], cur.fog * 0.2));
        for (const c of cacti) {
            const base = H - hills[c.x];
            ctx.fillStyle = c1;
            ctx.fillRect(c.x, base - c.h, 1, c.h);
            ctx.fillStyle = c2;
            if (c.left) { ctx.fillRect(c.x - 1, base - c.h + 2, 1, 1); ctx.fillRect(c.x - 2, base - c.h + 1, 1, 2); }
            if (c.right) { ctx.fillRect(c.x + 1, base - c.h + 3, 1, 1); ctx.fillRect(c.x + 2, base - c.h + 2, 1, 2); }
        }
    }

    function drawWater(env, sun, moon) {
        if (currentBiome() !== "coastal" || !waterY) return;
        const startX = Math.floor(W * 0.44);
        const wCol = mix(env.skyBot, mul([32, 86, 146], env.light), 0.65);
        const deepC = mul(wCol, 0.72);
        for (let y = waterY; y < H; y++) {
            const t = (y - waterY) / Math.max(1, H - waterY);
            ctx.fillStyle = rgb(mix(wCol, deepC, t));
            const sx = y === waterY ? startX + 1 : startX;
            ctx.fillRect(sx, y, W - sx, 1);
        }
        // Subtle animated pixel wave glints (pseudo-random so they never stripe).
        const glint = rgb(mix(wCol, [245, 250, 255], 0.35 + 0.25 * env.light));
        ctx.fillStyle = glint;
        for (let y = waterY + 1; y < H; y += 2) {
            const drift = time * (1.2 + (y % 3) * 0.4);
            for (let x = startX + 1; x < W - 2; x += 4) {
                const h = Math.sin(x * 1.7 + y * 4.3 + drift) * Math.cos(x * 0.6 - y * 2.1);
                if (h > 0.62) ctx.fillRect(x, y, h > 0.8 ? 3 : 2, 1);
            }
        }
        // Sun & moon vertical shimmering reflections.
        const drawRefl = (body, col, strength) => {
            if (!body || body.x < startX - 2) return;
            for (let y = waterY; y < H; y++) {
                const t = (y - waterY) / Math.max(1, H - waterY);
                const wave = Math.sin(time * 3.2 + y * 1.4) * (1 + t * 2.5);
                const rw = Math.max(1, Math.round((1 - t * 0.45) * (body.r || 3)));
                ctx.fillStyle = rgba(col, strength * (1 - t * 0.65));
                ctx.fillRect(Math.round(body.x + wave - rw * 0.5), y, rw, 1);
            }
        };
        if (sun) drawRefl({ x: sun.x, r: 4 }, [255, 224, 128], 0.5 * sun.vis);
        if (moon) drawRefl(moon, [232, 236, 218], 0.42 * (1 - env.light * 0.5));
    }

    function drawPuddles(env) {
        if (!puddles.length) return;
        const wet = clamp(cur.rain * 2 + (data && data.recentRain ? 0.55 : 0), 0, 1);
        const icy = cur.icy > 0.5 || (wet > 0.1 && env.tempC <= 0);
        if (wet < 0.08 && !icy) return;
        const baseC = icy ? [196, 226, 248] : mix(env.skyBot, [110, 150, 200], 0.55);
        for (const p of puddles) {
            if (snowCover * (1 - (snowClear[p.x] || 0)) > 0.45 && !icy) continue;
            const y = H - hills[clamp(p.x, 0, W - 1)];
            ctx.fillStyle = rgba(baseC, icy ? 0.72 : wet * 0.65);
            ctx.fillRect(p.x, y, p.w, 1);
            if (cur.rain > 0.15 && Math.sin(time * 6 + p.x) > 0.65) {
                ctx.fillStyle = rgba([255, 255, 255], 0.5);
                ctx.fillRect(p.x + Math.floor(p.w / 2), y - 1, 1, 1);
            }
        }
    }

    function drawProp(env) {
        if (!prop) return;
        const base = H - hills[clamp(prop.x, 0, W - 1)];
        const litWin = clamp((0.76 - env.light) / 0.35, 0, 1);
        const shade = (c) => rgb(mix(tint(mul(c, env.light), env.tint, 0.55), [190, 195, 200], cur.fog * 0.2));
        if (prop.kind === "cabin") {
            const x = prop.x - 4;
            // Walls
            ctx.fillStyle = shade([126, 86, 56]);
            ctx.fillRect(x, base - 4, 8, 4);
            // Chimney
            ctx.fillStyle = shade([94, 92, 98]);
            ctx.fillRect(x + 6, base - 8, 2, 4);
            // Roof
            ctx.fillStyle = shade([148, 56, 48]);
            ctx.fillRect(x - 1, base - 5, 10, 1);
            ctx.fillRect(x, base - 6, 8, 1);
            ctx.fillRect(x + 1, base - 7, 6, 1);
            if (snowCover > 0.15) {
                ctx.fillStyle = shade([238, 242, 250]);
                ctx.fillRect(x + 1, base - 7, 6, 1);
                ctx.fillRect(x, base - 6, 4, 1);
            }
            // Door
            ctx.fillStyle = shade([74, 46, 28]);
            ctx.fillRect(x + 1, base - 3, 2, 3);
            // Window (glows warmly at dusk/night)
            ctx.fillStyle = litWin > 0.1 ? rgb(mix([80, 96, 118], [255, 214, 110], litWin)) : shade([110, 146, 178]);
            ctx.fillRect(x + 4, base - 3, 2, 2);
            if (litWin > 0.35) {
                ctx.fillStyle = rgba([255, 200, 90], litWin * 0.22);
                ctx.fillRect(x + 3, base - 4, 4, 4);
            }
        } else if (prop.kind === "tent") {
            const x = prop.x - 3;
            // A-frame tent
            ctx.fillStyle = shade([210, 128, 58]);
            ctx.fillRect(x, base - 1, 7, 1);
            ctx.fillRect(x + 1, base - 2, 5, 1);
            ctx.fillRect(x + 2, base - 3, 3, 1);
            ctx.fillRect(x + 3, base - 4, 1, 1);
            // Glowing door flap
            ctx.fillStyle = litWin > 0.1 ? rgb(mix([82, 50, 28], [255, 198, 92], litWin)) : shade([92, 52, 28]);
            ctx.fillRect(x + 3, base - 2, 1, 2);
            // Campfire beside tent
            const fx = x + 9;
            ctx.fillStyle = shade([78, 50, 32]);
            ctx.fillRect(fx - 1, base - 1, 3, 1);
            const fl = Math.sin(time * 14) > 0;
            ctx.fillStyle = fl ? "rgb(255,190,60)" : "rgb(255,120,40)";
            ctx.fillRect(fx, base - 2, 1, 1);
            if (fl) {
                ctx.fillStyle = "rgb(255,235,120)";
                ctx.fillRect(fx, base - 3, 1, 1);
            }
            if (litWin > 0.2) {
                ctx.fillStyle = rgba([255, 160, 60], 0.16 * litWin);
                ctx.fillRect(fx - 2, base - 3, 5, 3);
            }
        }
        // Drifting chimney / campfire smoke.
        for (const s of smoke) {
            ctx.fillStyle = rgba([215, 220, 228], s.life * 0.45);
            ctx.fillRect(Math.round(s.x), Math.round(s.y), s.sz, s.sz);
        }
    }

    // ---------- trees ----------
    function drawTrees(env) {
        const S = SEASONS[env.season] || SEASONS.summer;
        const shade = (c) => rgb(mix(tint(mul(c, env.light), env.tint, 0.55), [190, 195, 200], cur.fog * 0.2));
        const trunk = shade([92, 66, 46]);
        const snowC = shade([235, 240, 248]);
        const leafCols = S.trees ? S.trees.map(([l, d]) => [shade(l), shade(d)]) : null;
        const wk = Math.abs(cur.wind) * gust;
        const amp = Math.min(1.6, wk / 18);
        const lean = wk > 35 ? windDir() : 0;
        const snowy = snowCover > 0.35;
        const alpinePineCols = [shade([42, 92, 58]), shade([26, 62, 40])];
        const evergreen = Object.fromEntries(Object.entries(LEAVES).map(([k, v]) => [k, v.map(([l, d]) => [shade(l), shade(d)])]));
        const biome = currentBiome();
        const shrubCols = biome === "tundra" ? [shade([118, 100, 62]), shade([86, 72, 46])]
            : biome === "savanna" ? [shade([150, 140, 70]), shade([112, 104, 50])]
            : [shade([124, 128, 70]), shade([96, 100, 54])];
        const rockCols = [shade([128, 126, 122]), shade([92, 90, 88]), shade([160, 158, 152])];
        for (const t of trees) {
            const base = H - hills[t.x];
            if (t.kind === "rock") {
                const w = t.h + 1;
                ctx.fillStyle = rockCols[1];
                ctx.fillRect(t.x - (w >> 1), base - t.h, w, t.h);
                ctx.fillStyle = snowy ? snowC : rockCols[2];
                ctx.fillRect(t.x - (w >> 1), base - t.h, w - 1, 1);
                continue;
            }
            const shake = t.shake > 0.05 ? Math.round(Math.sin(time * 38 + t.ph) * 2 * t.shake) : 0;
            const s = clamp(Math.round(Math.sin(time * (1.4 + wk * 0.04) + t.ph) * amp) + lean + shake, -2, 2);
            if (t.kind === "shrub") {
                const [l, d] = shrubCols;
                ctx.fillStyle = l;
                ctx.fillRect(t.x - 1 + (t.h > 1 ? s >> 1 : 0), base - t.h, 3, t.h);
                ctx.fillStyle = d;
                ctx.fillRect(t.x + 1, base - 1, 1, 1);
                if (snowy) { ctx.fillStyle = snowC; ctx.fillRect(t.x - 1, base - t.h, 2, 1); }
                continue;
            }
            if (t.kind === "palm") {
                // Curved trunk leaning with the wind, fronds drooping both ways.
                const [leaf, dark] = evergreen.palm[0];
                const lean = t.k < 0.5 ? -1 : 1;
                let tx = t.x;
                ctx.fillStyle = trunk;
                for (let r = 0; r < t.h; r++) {
                    const f = r / t.h;
                    tx = t.x + Math.round(lean * f * f * 2 + s * f);
                    ctx.fillRect(tx, base - 1 - r, 1, 1);
                }
                const ty = base - t.h;
                ctx.fillStyle = leaf;
                ctx.fillRect(tx - 2, ty, 5, 1);
                ctx.fillRect(tx - 1, ty - 1, 3, 1);
                ctx.fillStyle = dark;
                ctx.fillRect(tx - 3, ty + 1, 1, 1);
                ctx.fillRect(tx + 3, ty + 1, 1, 1);
                ctx.fillRect(tx - 2 + s, ty + 1, 1, 1);
                ctx.fillRect(tx + 2 + s, ty + 1, 1, 1);
                ctx.fillStyle = shade([110, 76, 40]);
                ctx.fillRect(tx, ty + 1, 1, 1); // coconuts
                if (snowy) { ctx.fillStyle = snowC; ctx.fillRect(tx - 1, ty - 1, 2, 1); }
                continue;
            }
            if (t.kind === "acacia") {
                // Thin trunk forking into a wide flat-topped canopy.
                const [leaf, dark] = evergreen.acacia[0];
                const top = base - t.h;
                ctx.fillStyle = trunk;
                ctx.fillRect(t.x, top + 2, 1, t.h - 2);
                ctx.fillRect(t.x - 1, top + 2, 1, 1);
                ctx.fillRect(t.x + 1, top + 2, 1, 1);
                const cw = 5 + (t.h > 4 ? 2 : 0);
                ctx.fillStyle = leaf;
                ctx.fillRect(t.x - (cw >> 1) + s, top, cw, 1);
                ctx.fillStyle = dark;
                ctx.fillRect(t.x - (cw >> 1) - 1 + s, top + 1, cw + 2, 1);
                if (snowy) { ctx.fillStyle = snowC; ctx.fillRect(t.x - (cw >> 1) + s, top, cw, 1); }
                continue;
            }
            const trunkH = t.kind === "cypress" ? 1 : Math.max(1, Math.round(t.h * (t.kind === "jungle" ? 0.4 : 0.35)));
            const crownH = t.h - trunkH;
            const top = base - t.h;
            ctx.fillStyle = trunk;
            ctx.fillRect(t.x, base - trunkH, 1, trunkH);
            const ever = evergreen[t.kind];
            if (!leafCols && !t.pine && !ever) {
                // Bare winter tree: the upper trunk and twigs sway.
                for (let r = 0; r < crownH; r++) {
                    const off = r < crownH / 2 ? s : 0;
                    ctx.fillRect(t.x + off, top + r, 1, 1);
                }
                ctx.fillRect(t.x - 1 + s, top + 1, 1, 1);
                ctx.fillRect(t.x + 1 + s, top + Math.min(2, crownH - 1), 1, 1);
                if (snowy) {
                    ctx.fillStyle = snowC;
                    ctx.fillRect(t.x + s, top, 1, 1);
                    ctx.fillRect(t.x - 1 + s, top + 1, 1, 1);
                }
                continue;
            }
            const [leaf, dark] = ever ? ever[Math.floor(t.k * ever.length)]
                : t.pine && biome === "taiga" ? alpinePineCols
                : leafCols ? leafCols[Math.floor(t.k * leafCols.length)] : alpinePineCols;
            for (let r = 0; r < crownH; r++) {
                const off = r < crownH / 2 ? s : r < crownH * 0.8 ? Math.trunc(s / 2) : 0;
                let w;
                if (crownH < 3) w = r === 0 ? 1 : 3;
                else if (t.pine) w = Math.min(5, 1 + 2 * Math.round((r * 2) / (crownH - 1)));
                else if (t.kind === "cypress") w = r === 0 || r === crownH - 1 ? 1 : 3; // tall flame shape
                else if (t.kind === "jungle") w = r === 0 ? 5 : r === crownH - 1 ? 3 : 7; // big wide crown
                else w = r === 0 || r === crownH - 1 ? 3 : 5;
                const x0 = t.x + off - (w >> 1);
                ctx.fillStyle = leaf;
                ctx.fillRect(x0, top + r, w, 1);
                ctx.fillStyle = dark;
                ctx.fillRect(x0 + w - 1, top + r, 1, 1);
                if (snowy && (r === 0 || (t.pine && r % 2 === 0))) {
                    ctx.fillStyle = snowC;
                    ctx.fillRect(x0, top + r, Math.ceil(w / 2), 1);
                }
            }
        }
    }

    // ---------- clouds ----------
    let clouds = [];
    let deckOffset = 0;

    function makeCloud(near, x) {
        const sizeK = clamp(W / 110, 0.6, 1.5) * (near ? 1.25 : 0.8);
        const w = Math.max(8, Math.round(rand(12, 28) * sizeK));
        const h = Math.max(4, Math.round(w * rand(0.42, 0.55)));
        const n = 3 + Math.floor(Math.random() * 3);
        const circles = [];
        // Puffs sit on a flat base; the middle ones are biggest so the top forms a dome
        // with distinct bumps instead of a slab.
        for (let i = 0; i < n; i++) {
            const centre = 1 - Math.abs((i + 0.5) / n - 0.5) * 1.6;
            const r = Math.max(1.5, h * (0.32 + 0.38 * centre) * rand(0.85, 1.15));
            const cx = w * (0.2 + (0.6 * i) / Math.max(1, n - 1)) + rand(-1, 1);
            circles.push({ cx, cy: h - r, r: Math.min(r, cx + 0.5, w - cx + 0.5) });
        }
        const x0f = circles[0].cx, x1f = circles[n - 1].cx;
        const rows = [];
        const tops = new Array(w).fill(-1);
        for (let y = 0; y < h; y++) {
            const runs = [];
            let start = -1;
            for (let xx = 0; xx <= w; xx++) {
                let inside = false;
                if (xx < w) {
                    if (y >= h - 2 && xx >= x0f && xx <= x1f) inside = true;
                    else for (const c of circles) {
                        const dx = xx + 0.5 - c.cx, dy = y + 0.5 - c.cy;
                        if (dx * dx + dy * dy <= c.r * c.r) { inside = true; break; }
                    }
                }
                if (inside) {
                    if (tops[xx] < 0) tops[xx] = y;
                    if (start < 0) start = xx;
                } else if (start >= 0) {
                    runs.push([start, xx]);
                    start = -1;
                }
            }
            rows.push(runs);
        }
        const maxY = Math.max(2, H * (near ? 0.3 : 0.38) - h);
        return {
            x, y: Math.round(rand(1, maxY)), w, h, rows, tops, near,
            speed: near ? rand(1.4, 1.8) : rand(0.7, 1.0), alpha: 1, fading: false, vx: 0,
        };
    }

    function windDir() { return cur.wind >= 0 ? 1 : -1; }

    function populateClouds() {
        clouds = [];
        const n = targetCloudCount();
        for (let i = 0; i < n; i++) clouds.push(makeCloud(i % 3 === 0, rand(-20, W)));
    }
    function targetCloudCount() {
        return cur.cloud < 0.04 ? 0 : Math.round(1 + cur.cloud * W / 13);
    }

    function updateClouds(dt) {
        const wkm = Math.abs(cur.wind) * gust;
        const dir = windDir();
        const v = (0.8 + wkm * 0.11) * dir;
        deckOffset += v * dt;
        for (const c of clouds) {
            c.x += (v * c.speed + c.vx) * dt; // vx: a push from a swipe, fading out
            c.vx *= Math.max(0, 1 - dt * 0.8);
            if (c.fading) c.alpha -= dt * 0.25;
        }
        clouds = clouds.filter((c) => c.alpha > 0 && c.x < W + 40 && c.x + c.w > -40);
        const want = targetCloudCount();
        const live = clouds.filter((c) => !c.fading);
        if (live.length < want && Math.random() < dt * 2) {
            const near = Math.random() < 0.35;
            const c = makeCloud(near, 0);
            c.x = dir > 0 ? -c.w - rand(0, 10) : W + rand(0, 10);
            clouds.push(c);
        } else if (live.length > want + 1) {
            live[Math.floor(Math.random() * live.length)].fading = true;
        }
        clouds.sort((a, b) => a.near - b.near);
    }

    function drawCloud(c, lit, shade, deep, rim) {
        const ox = Math.round(c.x), oy = Math.round(c.y);
        ctx.globalAlpha = clamp(c.alpha, 0, 1);
        const sy = Math.floor(c.h * 0.6);
        for (let y = 0; y < c.h; y++) {
            ctx.fillStyle = y === c.h - 1 ? deep : y >= sy ? shade : lit;
            for (const r of c.rows[y]) ctx.fillRect(ox + r[0], oy + y, r[1] - r[0], 1);
        }
        ctx.fillStyle = rim;
        for (let x = 0; x < c.w; x++) if (c.tops[x] >= 0) ctx.fillRect(ox + x, oy + c.tops[x], 1, 1);
        ctx.globalAlpha = 1;
    }

    // ---------- particles ----------
    let drops = [];
    let splashes = [];
    let flakes = [];
    let hail = [];
    let streaks = [];
    let gust = 1;

    function surfaceAt(x) {
        const xi = clamp(Math.floor(x), 0, W - 1);
        return H - (hills[xi] || 0);
    }

    function updatePrecip(dt) {
        const pm = motionMode() === "reduced" ? 0.5 : 1; // fewer particles when motion is reduced
        const slant = clamp((cur.wind * gust) * 0.012, -0.7, 0.7);
        const ext = Math.ceil(Math.abs(slant) * H) + 2;
        const spawnX = () => (slant > 0 ? rand(-ext, W) : rand(0, W + ext));

        // Rain / drizzle
        const rainWant = Math.round(cur.rain * W * (cur.drizzle > 0.5 ? 0.5 : 0.9) * pm);
        while (drops.length < rainWant) {
            drops.push({
                x: spawnX(), y: initialized ? rand(-H * 0.3, 0) : rand(-H, H),
                vy: rand(55, 80) * (cur.drizzle > 0.5 ? 0.6 : 1) * (0.6 + 0.4 * H / 60),
                len: cur.drizzle > 0.5 ? 1 : 2 + (Math.random() < 0.4 ? 1 : 0),
            });
            if (drops.length > 2000) break;
        }
        // Particles carry an extra push (vx, ey) from swipes that fades out; anything
        // blown out of the scene is recycled at the top.
        const decay = Math.max(0, 1 - dt * 1.5);
        const blownAway = (p) => p.y < -H || p.x < -ext - 30 || p.x > W + ext + 30;
        for (let i = drops.length - 1; i >= 0; i--) {
            const d = drops[i];
            d.vx = (d.vx || 0) * decay;
            d.ey = (d.ey || 0) * decay;
            d.y += (d.vy + d.ey) * dt;
            d.x += (d.vy * slant + d.vx) * dt;
            const landed = d.y >= surfaceAt(d.x);
            if (landed || blownAway(d)) {
                if (landed && Math.random() < 0.35) {
                    splashes.push({ x: d.x, y: surfaceAt(d.x) - 1, vx: rand(-12, 12), vy: rand(-22, -10), life: 0.25 });
                }
                if (drops.length > rainWant) drops.splice(i, 1);
                else { d.x = spawnX(); d.y = rand(-6, 0); d.vx = 0; d.ey = 0; }
            }
        }
        for (let i = splashes.length - 1; i >= 0; i--) {
            const s = splashes[i];
            s.life -= dt;
            s.vy += 120 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            if (s.life <= 0) splashes.splice(i, 1);
        }

        // Snow
        const snowWant = Math.round(cur.snow * W * 0.8 * pm);
        while (flakes.length < snowWant) {
            flakes.push({
                x: spawnX(), y: initialized ? rand(-H * 0.2, 0) : rand(-H, H),
                vy: rand(6, 14) * (0.6 + 0.4 * H / 60), ph: rand(0, 6.28), sz: Math.random() < 0.12 ? 2 : 1,
            });
            if (flakes.length > 2000) break;
        }
        for (let i = flakes.length - 1; i >= 0; i--) {
            const f = flakes[i];
            f.vx = (f.vx || 0) * decay;
            f.ey = (f.ey || 0) * decay;
            f.y += (f.vy + f.ey) * dt;
            f.x += (Math.sin(time * 1.6 + f.ph) * 4 + cur.wind * gust * 0.12 + f.vx) * dt;
            if (f.y >= surfaceAt(f.x) || blownAway(f)) {
                if (flakes.length > snowWant) flakes.splice(i, 1);
                else { f.x = spawnX(); f.y = rand(-4, 0); f.vx = 0; f.ey = 0; }
            }
        }

        // Hail: fast, bounces once.
        const hailWant = Math.round(cur.hail * W * 0.35 * pm);
        while (hail.length < hailWant) {
            hail.push({ x: spawnX(), y: rand(-H * 0.3, 0), vy: rand(90, 120), bounced: false });
            if (hail.length > 800) break;
        }
        for (let i = hail.length - 1; i >= 0; i--) {
            const h = hail[i];
            h.vx = (h.vx || 0) * decay;
            h.ey = (h.ey || 0) * decay;
            h.vy += (h.bounced ? 200 : 0) * dt;
            h.y += (h.vy + h.ey) * dt;
            h.x += ((h.vy > 0 ? h.vy * slant * 0.5 : 6) + h.vx) * dt;
            const s = surfaceAt(h.x);
            if (!h.bounced && h.y >= s) { h.bounced = true; h.y = s - 1; h.vy = -h.vy * 0.25; h.ey = 0; }
            else if ((h.bounced && h.y >= s) || blownAway(h)) {
                if (hail.length > hailWant) hail.splice(i, 1);
                else { h.x = spawnX(); h.y = rand(-6, 0); h.vy = rand(90, 120); h.bounced = false; h.vx = 0; h.ey = 0; }
            }
        }

        // Wind streaks in strong gusts.
        const wk = Math.abs(cur.wind) * gust;
        if (wk > 22 && Math.random() < dt * (wk - 20) * 0.15 * pm) {
            const dir = windDir();
            streaks.push({
                x: dir > 0 ? -8 : W + 8, y: rand(H * 0.15, H * 0.75), len: Math.floor(rand(3, 8)),
                v: dir * rand(50, 90) * (wk / 30), life: rand(0.8, 1.6),
            });
        }
        for (let i = streaks.length - 1; i >= 0; i--) {
            const s = streaks[i];
            s.x += s.v * dt;
            s.life -= dt;
            if (s.life <= 0 || s.x < -20 || s.x > W + 20) streaks.splice(i, 1);
        }
    }

    // ---------- lightning ----------
    let flash = 0;
    let bolt = null;
    let nextStrike = 3;
    let secondFlash = -1;

    function strike(deckBottom, atX) {
        flash = 1;
        secondFlash = 0.12;
        let x = atX != null ? clamp(Math.round(atX), 0, W - 1) : Math.floor(rand(W * 0.1, W * 0.9));
        if (window.PW_COMPANIONS) window.PW_COMPANIONS.startle(x);
        if (window.PW_AUDIO) window.PW_AUDIO.thunder(Math.max(0.4, cur.thunder));
        let y = Math.max(1, Math.floor(deckBottom));
        const pts = [];
        const ground = (xx) => H - Math.max(front[clamp(xx, 0, W - 1)] || 0, hills[clamp(xx, 0, W - 1)] || 0);
        let branch = null;
        while (y < ground(x) && pts.length < 400) {
            pts.push([x, y]);
            if (Math.random() < 0.5) x += Math.random() < 0.5 ? -1 : 1;
            y += 1;
            if (!branch && Math.random() < 0.06 && y < H * 0.5) branch = { x, y, dx: Math.random() < 0.5 ? -1 : 1, n: Math.floor(rand(3, 8)) };
        }
        if (branch) {
            let bx = branch.x, by = branch.y;
            for (let i = 0; i < branch.n; i++) {
                bx += branch.dx * (Math.random() < 0.7 ? 1 : 0);
                by += 1;
                pts.push([bx, by]);
            }
        }
        bolt = { pts, life: 0.22 };
    }

    // ---------- interaction ----------
    /**
     * A swipe is a gust: dragging blows rain, snow, hail and leaves out of the
     * way, shoves clouds, opens holes in fog, sweeps snow off the ground, shakes
     * trees and scares birds. Just moving the pointer gives a gentle breath that
     * only nudges the particles and thins the fog.
     */
    function applyGust(dt) {
        if (!pointer.active) return;
        const sp = Math.hypot(pointer.vx, pointer.vy);
        if (sp < 8) return;
        const strength = pointer.down ? 1 : 0.35;
        const R = Math.max(6, Math.min(W, H) * 0.28);
        const k = strength * Math.min(1, dt * 12);
        const near = (p) => {
            const dx = p.x - pointer.x, dy = p.y - pointer.y;
            const d2 = dx * dx + dy * dy;
            return d2 > R * R ? 0 : (1 - Math.sqrt(d2) / R) * k;
        };
        for (const arr of [drops, flakes, hail]) {
            for (const p of arr) {
                const f = near(p);
                if (!f) continue;
                p.vx = (p.vx || 0) + pointer.vx * f * 0.9;
                p.ey = (p.ey || 0) + pointer.vy * f * 0.9;
            }
        }
        for (const arr of [splashes, bits]) {
            for (const p of arr) {
                const f = near(p);
                if (!f) continue;
                p.vx += pointer.vx * f * 0.9;
                p.vy += pointer.vy * f * 0.9;
                if (p.land && p.g === 0) p.g = 12; // a resting leaf lifts off again
            }
        }
        for (let x = Math.max(0, Math.floor(pointer.x - R)); x < Math.min(W, pointer.x + R); x++) {
            const f = (1 - Math.abs(x - pointer.x) / R) * k;
            fogClear[x] = Math.min(1, fogClear[x] + f * (pointer.down ? 1.5 : 0.4));
        }
        if (!pointer.down) return;
        for (const c of clouds) {
            if (pointer.x > c.x - 4 && pointer.x < c.x + c.w + 4 && pointer.y > c.y - 4 && pointer.y < c.y + c.h + 4) {
                c.vx = clamp(c.vx + pointer.vx * k * 0.5, -80, 80);
            }
        }
        if (pointer.y > surfaceAt(pointer.x) - 6) clearSnowAt(pointer.x, R * 0.5, k * 1.5);
        for (const t of trees) {
            const d = Math.hypot(t.x - pointer.x, H - hills[t.x] - t.h / 2 - pointer.y);
            if (d < R) t.shake = Math.max(t.shake, (1 - d / R) * 0.7);
        }
        scareBirds(pointer.x, pointer.y, R * 1.5);
    }

    function scareBirds(x, y, r) {
        for (const b of birds) {
            if (Math.hypot(b.x - x, b.y - y) < r && !b.scared) {
                b.scared = true;
                b.v = (b.x >= x ? 1 : -1) * Math.max(Math.abs(b.v) * 2.5, 25);
                b.vy = -rand(15, 30);
            }
        }
    }

    function treeAt(x, y) {
        return trees.find((t) => {
            const base = H - hills[t.x];
            return Math.abs(t.x - x) <= 2.5 && y >= base - t.h - 1 && y <= base;
        });
    }

    function cloudAt(x, y) {
        for (let i = clouds.length - 1; i >= 0; i--) {
            const c = clouds[i];
            const lx = Math.floor(x - c.x), ly = Math.floor(y - c.y);
            if (lx < 0 || ly < 0 || lx >= c.w || ly >= c.h) continue;
            if (c.rows[ly].some(([a, b]) => lx >= a && lx < b)) return c;
        }
        return null;
    }

    function shakeTree(t) {
        t.shake = 1;
        const S = SEASONS[lastEnv ? lastEnv.season : "summer"] || SEASONS.summer;
        const x = t.x, y = H - hills[t.x] - t.h + 1;
        const leafOpts = { sp: 10, up: 6, g: 12, sway: 6, life: 6, drag: 0.8, land: true };
        if (snowCover > 0.35) spawnBits(x, y, 6, [[240, 244, 250]], { sp: 8, up: 4, g: 30, life: 1.2 });
        if (t.kind === "rock") return;
        if (LEAVES[t.kind] || t.kind === "shrub") {
            const [l, d] = (LEAVES[t.kind] || [[[124, 128, 70], [96, 100, 54]]])[0];
            spawnBits(x, y, 4, [l, d], leafOpts);
            return;
        }
        if (!S.trees) return; // bare winter tree
        const seasonName = lastEnv ? lastEnv.season : "summer";
        if (seasonName === "autumn") spawnBits(x, y, 9, [[214, 124, 42], [226, 182, 58], [186, 64, 44]], leafOpts);
        else if (seasonName === "spring") spawnBits(x, y, 8, [[255, 186, 214], [250, 250, 250], [232, 170, 200]], leafOpts);
        else spawnBits(x, y, 3, [[70, 132, 60], [54, 118, 56]], leafOpts);
    }

    function groundTap(x, y) {
        const s = surfaceAt(x);
        if (snowCover * (1 - (snowClear[Math.floor(x)] || 0)) > 0.15) {
            spawnBits(x, s - 1, 10, [[244, 247, 252], [220, 228, 240]], { sp: 14, up: 18, g: 60, life: 1 });
            clearSnowAt(x, 2, 1);
        } else if (cur.rain > 0.05) {
            spawnBits(x, s - 1, 10, [[176, 196, 226], [210, 225, 245]], { sp: 20, up: 35, g: 120, life: 0.6 });
        } else {
            const season = lastEnv ? lastEnv.season : "summer";
            const cols = season === "autumn" ? [[214, 124, 42], [186, 64, 44]]
                : season === "spring" ? [[255, 186, 214], [255, 236, 130], [120, 180, 90]]
                : season === "winter" ? [[150, 140, 130], [120, 112, 104]]
                : [[90, 150, 70], [120, 180, 90], [244, 222, 96]];
            spawnBits(x, s - 1, 7, cols, { sp: 10, up: 20, g: 70, life: 0.9, land: true });
        }
    }

    function sparkle(x, y, cols, n) {
        spawnBits(x, y, n, cols, { sp: 30, up: 30, g: 0, life: 0.7, drag: 2 });
    }

    /** What a click does depends on what is under it. */
    function handleClick(x, y) {
        const env = lastEnv || { star: 0, light: 1 };
        if (prop && Math.abs(x - prop.x) < 8 && Math.abs(y - (surfaceAt(prop.x) - 3)) < 7) {
            const sy = surfaceAt(prop.x) - (prop.kind === "cabin" ? 8 : 3);
            for (let i = 0; i < 6; i++) {
                smoke.push({ x: prop.x + (prop.kind === "cabin" ? 2 : 6) + rand(-1, 1), y: sy, vx: rand(-2, 2), vy: -rand(4, 9), life: 1, sz: 1 });
            }
            if (prop.kind === "tent") {
                sparkle(prop.x + 6, surfaceAt(prop.x) - 2, [[255, 220, 100], [255, 130, 40]], 10);
            }
            return;
        }
        if (birds.some((b) => Math.hypot(b.x - x, b.y - y) < 5)) { scareBirds(x, y, 12); return; }
        const t = treeAt(x, y);
        if (t) { shakeTree(t); return; }
        const bld = buildingAt(x, y);
        if (bld) { bld.flip = !bld.flip; return; }
        if (lastSun && Math.abs(x - lastSun.x) <= lastSun.r + 1 && Math.abs(y - lastSun.y) <= lastSun.r + 1) {
            sparkle(lastSun.x, lastSun.y, [[255, 230, 120], [255, 250, 210], [255, 190, 80]], 18);
            return;
        }
        if (partyBall && Math.hypot(x - partyBall.x, y - partyBall.y) <= partyBall.r + 2) {
            // Give the disco ball a push: it spins faster for a moment and throws sparkles.
            partyKick = 2.5;
            sparkle(partyBall.x, partyBall.y, PARTY_COLOURS, 22);
            return;
        }
        const c = cloudAt(x, y);
        if (c) {
            // Squeeze the cloud: a short local shower (snow when it is cold), or a
            // bolt from it when a storm is on.
            if (cur.thunder > 0.3 || cur.gloom > 0.85) strike(c.y + c.h, x);
            showers.push({ c, life: 2.5, snow: tempC() < 1 });
            c.vx += rand(-6, 6);
            return;
        }
        if (lastMoon && Math.hypot(x - lastMoon.x, y - lastMoon.y) <= lastMoon.r + 1) {
            sparkle(lastMoon.x, lastMoon.y, [[236, 236, 214], [200, 210, 240]], 12);
            return;
        }
        if (y >= surfaceAt(x) - 1) { groundTap(x, y); return; }
        if (y < deckBottomY() && cur.cloud > 0.6) {
            if (cur.thunder > 0.3) strike(deckBottomY(), x);
            else showers.push({ x0: x - 6, x1: x + 6, y: deckBottomY(), life: 2, snow: tempC() < 1 });
            return;
        }
        if (cur.thunder > 0.3) { strike(deckBottomY(), x); return; }
        if (env.star > 0.5) {
            // Wish upon a star: a shooting star from where you clicked.
            shooting = { x, y, vx: -rand(40, 70) * (x < W / 2 ? -1 : 1), vy: rand(12, 22), life: 0.7 };
            return;
        }
        // A daytime sky: a little flock takes off from there.
        const dir = x < W / 2 ? 1 : -1;
        for (let i = 0; i < 3; i++) birds.push({ x: x - dir * i * 4, y: y + i, v: dir * rand(14, 20), vy: -rand(4, 10), ph: rand(0, 6.28) });
    }

    function updateInteraction(dt) {
        applyGust(dt);
        pointer.vx *= Math.max(0, 1 - dt * 6);
        pointer.vy *= Math.max(0, 1 - dt * 6);
        for (const t of trees) t.shake = Math.max(0, t.shake - dt * 1.5);
        // Swept fog drifts back; swept snow refills while it is snowing.
        let refill = false;
        for (let x = 0; x < W; x++) {
            if (fogClear[x] > 0) fogClear[x] = Math.max(0, fogClear[x] - dt * 0.12);
            if (snowClear[x] > 0 && cur.snow > 0.05) {
                snowClear[x] = Math.max(0, snowClear[x] - dt * cur.snow * 0.08);
                refill = true;
            }
        }
        if (refill && Math.random() < dt * 3) snowClearVer++;
        for (let i = bits.length - 1; i >= 0; i--) {
            const b = bits[i];
            b.vy += b.g * dt;
            b.vx *= Math.max(0, 1 - dt * b.drag);
            b.x += (b.vx + Math.sin(time * 3 + b.ph) * b.sway) * dt;
            b.y += b.vy * dt;
            b.life -= dt;
            if (b.land && b.g > 0 && b.y >= surfaceAt(b.x) - 1) {
                // Leaves and petals settle on the ground for a moment.
                b.y = surfaceAt(b.x) - 1; b.vx = 0; b.vy = 0; b.g = 0; b.sway = 0;
                b.life = Math.min(b.life, 2.5);
            }
            if (b.life <= 0 || b.y > H + 2) bits.splice(i, 1);
        }
        for (let i = showers.length - 1; i >= 0; i--) {
            const s = showers[i];
            s.life -= dt;
            const x0 = s.c ? s.c.x + 2 : s.x0, x1 = s.c ? s.c.x + s.c.w - 2 : s.x1;
            const y0 = s.c ? s.c.y + s.c.h : s.y;
            const n = Math.round(dt * 60 * Math.max(1, (x1 - x0) / 10));
            for (let j = 0; j < n; j++) {
                if (s.snow) flakes.push({ x: rand(x0, x1), y: y0, vy: rand(6, 14), ph: rand(0, 6.28), sz: 1 });
                else drops.push({ x: rand(x0, x1), y: y0, vy: rand(55, 80), len: 2 });
            }
            if (s.life <= 0 || (s.c && clouds.indexOf(s.c) < 0)) showers.splice(i, 1);
        }
    }

    function toArt(e) {
        const r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) / PS, y: (e.clientY - r.top) / PS };
    }
    let press = null;
    canvas.addEventListener("pointermove", (e) => {
        const p = toArt(e);
        const now = performance.now();
        const dts = (now - pointer.t) / 1000;
        if (pointer.active && dts > 0 && dts < 0.2) {
            pointer.vx = lerp(pointer.vx, clamp((p.x - pointer.x) / dts, -400, 400), 0.5);
            pointer.vy = lerp(pointer.vy, clamp((p.y - pointer.y) / dts, -400, 400), 0.5);
        }
        if (press) press.moved += Math.hypot(p.x - pointer.x, p.y - pointer.y);
        pointer.x = p.x;
        pointer.y = p.y;
        pointer.t = now;
        pointer.active = true;
    });
    canvas.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        canvas.setPointerCapture(e.pointerId);
        const p = toArt(e);
        pointer.x = p.x; pointer.y = p.y; pointer.t = performance.now();
        pointer.active = true;
        pointer.down = true;
        press = { x: p.x, y: p.y, t: performance.now(), moved: 0 };
        canvas.classList.add("dragging");
    });
    const release = (e) => {
        if (press && press.moved < 3 && performance.now() - press.t < 450) {
            handleClick(press.x, press.y);
            if (motionMode() === "still") drawNow();
        }
        press = null;
        pointer.down = false;
        canvas.classList.remove("dragging");
        if (e && e.pointerId != null && canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("pointerleave", () => { if (!pointer.down) pointer.active = false; });

    // ---------- fauna / extras ----------
    let birds = [];
    let birdTimer = 6;
    let shooting = null;
    let shootTimer = 10;

    // ---------- main loop ----------
    let time = 0;
    const FRAME = 1000 / 30; // 30 fps is plenty for pixel art and halves CPU use
    let last = -1;

    function frame(now) {
        requestAnimationFrame(frame);
        const mode = motionMode();
        // "still" redraws twice a minute so the time of day keeps moving.
        const interval = mode === "full" ? FRAME : mode === "reduced" ? 100 : 30000;
        if (last < 0) last = now - interval; // draw on the very first frame
        const elapsed = now - last;
        if (elapsed < interval - 1) return;
        last = now;
        if (W <= 0 || H <= 0) return;
        if (mode !== "still") step(Math.min(0.12, elapsed / 1000));
        draw();
    }

    function drawNow() {
        if (W > 0 && H > 0) draw();
    }

    /** For "still" mode: run the simulation briefly so the frozen frame looks natural. */
    function settle() {
        if (W <= 0 || H <= 0) return;
        for (let i = 0; i < 150; i++) step(0.033);
        bolt = null;
        flash = 0;
        secondFlash = -1;
    }

    let snowSaveT = 0;
    function step(dt) {
        time += dt;
        partyT = clamp(partyT + (settings.party ? dt : -dt) / PARTY_DROP, 0, 1);
        const k = Math.min(1, dt * 0.25);
        for (const key of KEYS) cur[key] += (target[key] - cur[key]) * k;
        gust = 1 + 0.25 * Math.sin(time * 0.7) + 0.15 * Math.sin(time * 1.9 + 1);

        // Snow builds up while it snows and melts slowly when it is above freezing.
        const tC = tempC();
        if (cur.snow > 0.05) snowCover = clamp(snowCover + dt * cur.snow * 0.02, 0, 1);
        else if (tC > 1 || cur.rain > 0.2) snowCover = clamp(snowCover - dt * 0.006, 0, 1);
        snowSaveT += dt;
        if (snowSaveT > 5) { snowSaveT = 0; vscode.setState({ snowCover }); }

        updateClouds(dt);
        updatePrecip(dt);
        updateInteraction(dt);
        if (window.PW_COMPANIONS) window.PW_COMPANIONS.tick(dt);
        if (window.PW_AUDIO) {
            window.PW_AUDIO.update({
                rain: cur.rain, drizzle: cur.drizzle, wind: cur.wind * gust,
                thunder: cur.thunder, snow: cur.snow,
                night: lastEnv ? lastEnv.star > 0.5 : false,
                tempC: tC,
            });
        }

        // Cozy chimney / campfire smoke
        if (prop && Math.random() < dt * (prop.kind === "cabin" ? 2.4 : 2.0)) {
            const py = surfaceAt(prop.x);
            smoke.push({
                x: prop.x + (prop.kind === "cabin" ? 2.5 : 6),
                y: py - (prop.kind === "cabin" ? 8 : 3),
                vx: (cur.wind * gust) * 0.16 + rand(-1, 1),
                vy: -rand(3.5, 6.5),
                life: 1,
                sz: 1,
            });
        }
        for (let i = smoke.length - 1; i >= 0; i--) {
            const s = smoke[i];
            s.x += (s.vx + cur.wind * 0.1) * dt;
            s.y += s.vy * dt;
            s.life -= dt * 0.48;
            if (s.life <= 0) smoke.splice(i, 1);
        }

        // Fireflies on calm warm nights.
        const calmWarmNight = lastEnv && lastEnv.light < 0.45 && cur.rain < 0.08 && cur.snow < 0.05 && Math.abs(cur.wind) < 25 && tC > 12;
        if (calmWarmNight && fireflies.length < Math.max(4, Math.round(W / 18)) && Math.random() < dt * 2) {
            const fx = rand(4, W - 4);
            fireflies.push({ x: fx, y: surfaceAt(fx) - rand(2, 12), ph: rand(0, 6.28), vx: rand(-3, 3), vy: rand(-1.5, 1.5), life: rand(4, 10) });
        }
        for (let i = fireflies.length - 1; i >= 0; i--) {
            const f = fireflies[i];
            f.x += f.vx * dt;
            f.y += (f.vy + Math.sin(time * 2 + f.ph) * 2) * dt;
            f.life -= dt * (calmWarmNight ? 1 : 3);
            if (f.life <= 0 || f.x < 1 || f.x > W - 1) fireflies.splice(i, 1);
        }

        // Lightning
        if (cur.thunder > 0.3) {
            nextStrike -= dt;
            if (nextStrike <= 0) {
                strike(deckBottomY());
                nextStrike = rand(2, 9) / cur.thunder;
            }
        }
        if (secondFlash > 0) {
            secondFlash -= dt;
            if (secondFlash <= 0) flash = Math.max(flash, 0.7);
        }
        flash = Math.max(0, flash - dt * 4);
        if (bolt) { bolt.life -= dt; if (bolt.life <= 0) bolt = null; }

        // Birds on calm clear days.
        const env = lastEnv;
        if (env && env.light > 0.8 && cur.cloud < 0.6 && cur.rain < 0.05 && cur.snow < 0.05) {
            birdTimer -= dt;
            if (birdTimer <= 0) {
                const dir = windDir();
                const n = 2 + Math.floor(Math.random() * 3);
                const y0 = rand(H * 0.15, H * 0.35);
                for (let i = 0; i < n; i++) {
                    birds.push({ x: dir > 0 ? -4 - i * 5 : W + 4 + i * 5, y: y0 + (i % 2) * 2 + i, v: dir * rand(7, 10), ph: rand(0, 6.28) });
                }
                birdTimer = rand(18, 45);
            }
        }
        for (const b of birds) {
            b.x += b.v * dt;
            b.y += Math.sin(time * 2 + b.ph) * 0.05 + (b.vy || 0) * dt;
            if (b.vy) b.vy *= Math.max(0, 1 - dt * 0.8);
        }
        birds = birds.filter((b) => b.x > -20 && b.x < W + 20 && b.y > -10);

        // Shooting stars on clear nights (boosted during annual meteor showers).
        const shower = AS.meteorShower ? AS.meteorShower(new Date(Date.now() + utcOffsetMs())) : null;
        if (env && env.star > 0.7 && cur.cloud < 0.35) {
            shootTimer -= dt;
            if (shootTimer <= 0 && !shooting) {
                shooting = { x: rand(W * 0.2, W), y: rand(0, H * 0.25), vx: -rand(40, 70), vy: rand(12, 22), life: shower ? 0.75 : 0.6 };
                const baseWait = shower ? rand(2.5, 7) / shower.intensity : rand(12, 35);
                shootTimer = baseWait;
            }
        }
        if (shooting) {
            shooting.x += shooting.vx * dt; shooting.y += shooting.vy * dt; shooting.life -= dt;
            if (shooting.life <= 0) shooting = null;
        }
    }

    function tempC() {
        if (!data) return 10;
        return data.units === "°F" ? ((data.temp - 32) * 5) / 9 : data.temp;
    }

    function deckBottomY() {
        const deck = clamp((cur.cloud - 0.55) / 0.45, 0, 1);
        return deck * H * 0.22 + 2;
    }

    let lastEnv = null;

    function draw() {
        const tm = timeState();
        const pal = paletteAt(tm.m, tm.sr, tm.ss);
        const gloomAmt = cur.gloom * cur.cloud;
        const light = pal.light * (1 - 0.45 * gloomAmt) * (1 - 0.15 * cur.fog);
        const themeMode = settings.sky === "theme";
        const mode = motionMode();

        let skyTop, skyBot;
        if (themeMode) {
            skyTop = skyBot = themeBg();
        } else {
            const greyTop = mix([24, 26, 32], [112, 118, 128], pal.light);
            const greyBot = mix([38, 40, 48], [156, 162, 170], pal.light);
            const g = clamp(gloomAmt * 0.95 + cur.cloud * 0.15, 0, 1);
            skyTop = mix(pal.top, greyTop, g);
            skyBot = mix(pal.bot, greyBot, g);
            const fogC = mul([196, 200, 206], 0.35 + 0.65 * pal.light);
            skyTop = mix(skyTop, fogC, cur.fog * 0.5);
            skyBot = mix(skyBot, fogC, cur.fog * 0.75);
        }
        const env = {
            light, tint: pal.tint, skyBot, gloomAmt, star: pal.star, tempC: tempC(), season: currentSeason(),
        };
        lastEnv = env;

        // Sky
        if (themeMode) {
            ctx.clearRect(0, 0, W, H);
        } else {
            const band = Math.max(2, Math.round(H / 12));
            for (let y = 0; y < H; y += band) {
                ctx.fillStyle = rgb(mix(skyTop, skyBot, clamp(y / (H * 0.75), 0, 1)));
                ctx.fillRect(0, y, W, band);
            }
        }

        // Stars
        const starA = pal.star * (1 - cur.cloud * 0.95) * (1 - cur.fog) * (currentBiome() === "city" ? 0.45 : 1);
        if (starA > 0.02) {
            for (const s of stars) {
                const a = starA * s.b * (0.55 + 0.45 * Math.sin(time * 2 + s.ph));
                if (a < 0.08) continue;
                ctx.fillStyle = `rgba(255,255,240,${a.toFixed(2)})`;
                ctx.fillRect(s.x, s.y, 1, 1);
            }
        }
        if (shooting) {
            for (let i = 0; i < 5; i++) {
                ctx.fillStyle = `rgba(255,255,230,${(shooting.life * (1 - i / 5)).toFixed(2)})`;
                ctx.fillRect(Math.round(shooting.x - shooting.vx * i * 0.012), Math.round(shooting.y - shooting.vy * i * 0.012), 1, 1);
            }
        }

        // Aurora: only in a dark sky, and the clouds hide it.
        const auroraA = cur.aurora * clamp((pal.star - 0.4) / 0.5, 0, 1) * (1 - cur.cloud) * (1 - cur.fog);
        if (auroraA > 0.02) drawAurora(auroraA);

        const sun = drawCelestial(tm, pal);

        // Rainbow opposite the sun, after rain, while the sun shines.
        const rainbowA = cur.rainbow * (sun ? sun.vis : 0) * clamp((pal.light - 0.6) / 0.3, 0, 1) *
            clamp(1 - cur.rain * 3, 0, 1) * (1 - cur.fog);
        if (rainbowA > 0.02 && sun) drawRainbow(sun.x, rainbowA);

        // Cloud colours
        const cBase = mix([250, 251, 253], [88, 92, 104], clamp(cur.gloom, 0, 1));
        const cLit = tint(mul(cBase, 0.3 + 0.7 * pal.light), pal.tint, 0.5);
        const lit = rgb(cLit);
        const shade = rgb(mul(cLit, 0.8));
        const deep = rgb(mul(cLit, 0.66));
        const rim = rgb(mix(cLit, [255, 255, 255], 0.35 * pal.light));

        // Overcast deck
        const deck = clamp((cur.cloud - 0.55) / 0.45, 0, 1);
        if (deck > 0.01) {
            const depth = deck * H * 0.22;
            const deckC = mul(cLit, 0.82);
            const edge = (x) => depth + 1.6 * Math.sin((x - deckOffset) * 0.27) + 1.2 * Math.sin((x - deckOffset * 0.6) * 0.11 + 1);
            ctx.fillStyle = rgb(deckC);
            for (let x = 0; x < W; x++) {
                const b = edge(x);
                if (b > 0) ctx.fillRect(x, 0, 1, Math.round(b));
            }
            ctx.fillStyle = rgb(mul(deckC, 0.85));
            for (let x = 0; x < W; x++) {
                const b = edge(x);
                if (b > 1) ctx.fillRect(x, Math.round(b) - 1, 1, 1);
            }
        }

        for (const c of clouds) if (!c.near) drawCloud(c, lit, shade, deep, rim);

        renderTerrain(env);
        ctx.drawImage(tCanvas, 0, 0);
        const biome = currentBiome();
        if (biome === "city") drawCity(env, sun);
        else if (biome === "desert") drawCacti(env);
        else {
            drawTrees(env);
            if (biome === "coastal") drawWater(env, sun, lastMoon);
        }
        drawPuddles(env);
        drawProp(env);
        if (settings.clock) drawClock(tm, pal);

        // Fireflies
        for (const f of fireflies) {
            const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 4 + f.ph), 2);
            ctx.fillStyle = rgba([230, 255, 118], pulse * Math.min(1, f.life));
            ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
        }

        // Birds
        if (birds.length) {
            ctx.fillStyle = rgb(mul([40, 40, 52], 0.6 + 0.4 * light));
            for (const b of birds) {
                const x = Math.round(b.x), y = Math.round(b.y);
                const up = Math.sin(time * 9 + b.ph) > 0;
                ctx.fillRect(x, y, 1, 1);
                ctx.fillRect(x - 1, up ? y - 1 : y, 1, 1);
                ctx.fillRect(x + 1, up ? y - 1 : y, 1, 1);
            }
        }

        for (const c of clouds) if (c.near) drawCloud(c, lit, shade, deep, rim);
        if (partyT > 0) drawParty(); // above the low clouds, so the ball always shows

        // Fog bands
        if (cur.fog > 0.03) {
            // Fog thins where it has been swept (fogClear) and drifts back in.
            const open = (x) => 1 - (fogClear[clamp(Math.floor(x), 0, W - 1)] || 0);
            ctx.fillStyle = rgb(mul([200, 204, 210], 0.35 + 0.65 * pal.light));
            for (let x = 0; x < W; x += 4) {
                ctx.globalAlpha = cur.fog * 0.25 * open(x + 2);
                ctx.fillRect(x, 0, 4, H);
            }
            for (let i = 0; i < 4; i++) {
                const cy = H * (0.5 + i * 0.13) + Math.sin(time * 0.25 + i * 1.7) * 2;
                const th = 2 + i;
                const off = Math.round(time * (2 + i) * windDir()) % 12;
                for (let x = -12 + off; x < W; x += 12) {
                    const o = open(x + 4);
                    if (o < 0.05) continue;
                    for (let dy = -th; dy <= th; dy++) {
                        ctx.globalAlpha = cur.fog * 0.35 * (1 - Math.abs(dy) / (th + 1)) * o;
                        ctx.fillRect(x, Math.round(cy + dy), 9, 1);
                    }
                }
            }
            ctx.globalAlpha = 1;
        }

        // Wind streaks
        for (const s of streaks) {
            ctx.fillStyle = rgba([255, 255, 255], 0.22 * Math.min(1, s.life) * (0.4 + 0.6 * pal.light));
            ctx.fillRect(Math.round(s.x), Math.round(s.y), s.len, 1);
        }

        // Precipitation
        const night = pal.light < 0.5;
        const rainC = cur.icy > 0.5 ? [200, 230, 250] : night ? [120, 136, 172] : [176, 196, 226];
        if (drops.length) {
            ctx.fillStyle = rgb(rainC);
            const slant = clamp((cur.wind * gust) * 0.012, -0.7, 0.7);
            for (const d of drops) {
                for (let i = 0; i < d.len; i++) {
                    ctx.fillRect(Math.round(d.x - slant * i), Math.round(d.y - i), 1, 1);
                }
            }
            ctx.fillStyle = rgb(mix(rainC, [255, 255, 255], 0.3));
            for (const s of splashes) ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
        }
        if (flakes.length) {
            ctx.fillStyle = rgb(night ? [190, 196, 214] : [250, 252, 255]);
            for (const f of flakes) ctx.fillRect(Math.round(f.x), Math.round(f.y), f.sz, f.sz);
        }
        if (hail.length) {
            ctx.fillStyle = rgb(night ? [200, 208, 224] : [240, 246, 255]);
            for (const h of hail) ctx.fillRect(Math.round(h.x), Math.round(h.y), 1, 1);
        }

        // Leaves, petals, sparkles and puffs from interactions.
        const bitLight = 0.45 + 0.55 * pal.light;
        for (const b of bits) {
            ctx.fillStyle = rgba(mul(b.c, bitLight), Math.min(1, (b.life / b.max) * 2.5));
            ctx.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
        }

        // Lightning. The full-screen flash is skipped when motion is reduced
        // (flashing can be uncomfortable or trigger photosensitivity).
        if (bolt) {
            ctx.fillStyle = "rgb(255,255,225)";
            for (const p of bolt.pts) ctx.fillRect(p[0], p[1], 1, 1);
            ctx.fillStyle = "rgba(200,210,255,0.5)";
            for (const p of bolt.pts) { ctx.fillRect(p[0] - 1, p[1], 1, 1); ctx.fillRect(p[0] + 1, p[1], 1, 1); }
        }
        if (flash > 0.01 && mode === "full") {
            ctx.fillStyle = `rgba(235,240,255,${(flash * 0.45).toFixed(2)})`;
            ctx.fillRect(0, 0, W, H);
        }

        // Subtle heat shimmer on very hot sunny days.
        if (mode === "full" && env.tempC >= 33 && env.light > 0.7 && cur.rain < 0.05 && W > 0 && H > 16) {
            const hy = Math.max(0, Math.round(H * 0.62));
            for (let y = hy; y < H - 2; y += 3) {
                const shift = Math.round(Math.sin(time * 5 + y * 0.8) * 1);
                if (shift !== 0) ctx.drawImage(canvas, 0, y, W, 1, shift, y, W, 1);
            }
        }

        // Retro color palette post-process (gameboy, pico8, sakura, nord).
        if (RETRO_PALETTES[settings.sky]) applyRetroPalette(settings.sky);

        if (window.PW_COMPANIONS) window.PW_COMPANIONS.render();
    }

    /**
     * Aurora curtains. `level` 0..1 is a normal display; 1..2 is a geomagnetic
     * storm: the curtains cover more of the sky, hang lower, move faster, gain red
     * tops and a second band, and the horizon glows green. Moving the pointer
     * over the sky makes the curtain under it flare.
     */
    function drawAurora(level) {
        const A = Math.min(1, level);
        const storm = clamp(level - 1, 0, 1);
        const speed = 1 + storm * 1.2;
        const stepY = 2;
        if (storm > 0.05) {
            // Green glow along the horizon.
            const gy = Math.round(H * 0.45);
            for (let y = 0; y < H * 0.25; y += stepY) {
                ctx.fillStyle = rgba([60, 220, 140], storm * 0.12 * (1 - y / (H * 0.25)));
                ctx.fillRect(0, gy - y, W, stepY);
            }
        }
        const bands = storm > 0.3 ? 2 : 1;
        for (let band = 0; band < bands; band++) {
            const ph = band * 2.1;
            const bandA = band === 0 ? 1 : storm * 0.7;
            for (let x = 0; x < W; x++) {
                const wave = 0.5 + 0.5 * Math.sin(x * 0.09 + time * 0.35 * speed + ph) *
                    Math.sin(x * 0.031 - time * 0.21 * speed + 1.3 + ph);
                let I = Math.pow(wave, 2 - storm * 1.2);
                if (pointer.active) {
                    const d = Math.abs(x - pointer.x);
                    if (d < 14) I = Math.min(1.4, I + (1 - d / 14) * 0.6);
                }
                if (I < 0.04) continue;
                const top = Math.round(H * (0.04 - storm * 0.03) + (Math.sin(x * 0.045 + time * 0.25 * speed + ph) + 1) * H * 0.05 + band * H * 0.06);
                const len = Math.round(H * (0.16 + 0.14 * I) * (1 + storm * 0.7));
                for (let dy = 0; dy < len; dy += stepY) {
                    const f = dy / len; // 0 = top of the curtain, 1 = bottom
                    let c = f < 0.35 ? mix([170, 90, 230], [90, 220, 170], f / 0.35) : [80, 255, 160];
                    if (storm > 0 && f < 0.3) c = mix(c, [255, 60, 90], storm * (1 - f / 0.3));
                    const fall = f < 0.8 ? 0.15 + 0.5 * f : (0.55 * (1 - f)) / 0.2;
                    ctx.fillStyle = rgba(c, A * bandA * I * fall * (0.8 + storm * 0.3));
                    ctx.fillRect(x, top + dy, 1, stepY);
                }
            }
        }
    }

    function drawRainbow(sunX, alpha) {
        const cols = [[255, 70, 70], [255, 150, 50], [255, 230, 70], [90, 210, 90], [70, 150, 255], [140, 90, 220]];
        const cx = W - sunX;
        const cy = Math.round(H * 0.98);
        const R = Math.round(Math.min(W * 0.42, H * 0.8));
        const bw = Math.max(1, Math.round(H / 80));
        ctx.globalAlpha = 0.32 * alpha;
        cols.forEach((c, k) => {
            ctx.fillStyle = rgb(c);
            for (let b = 0; b < bw; b++) {
                const r = R - k * bw - b;
                if (r <= 0) continue;
                const steps = Math.ceil(Math.PI * r);
                for (let i = 0; i <= steps; i++) {
                    const ang = Math.PI + (Math.PI * i) / steps;
                    ctx.fillRect(Math.round(cx + Math.cos(ang) * r), Math.round(cy + Math.sin(ang) * r), 1, 1);
                }
            }
        });
        ctx.globalAlpha = 1;
    }

    /** Draws sun and moon; returns the sun's position and visibility (or null). */
    /** The sun's path: p = 0 at sunrise on the left, 1 at sunset on the right. */
    function arcPoint(p) {
        // With the clock dial on, the arc stays clear of the hour labels along the top.
        const arcTop = settings.clock && H >= 40 ? Math.round(H * 0.26) : Math.max(2, Math.round(H * 0.08));
        const arcBottom = Math.round(H * 0.62);
        return {
            x: Math.round(W * 0.1 + p * W * 0.8),
            y: Math.round(arcBottom - Math.sin(Math.PI * clamp(p, -0.2, 1.2)) * (arcBottom - arcTop)),
        };
    }

    // ---------- clock dial ----------
    // The top half of the scene is a 24-hour dial. The sun is the hand from sunrise to
    // sunset and the moon from sunset to sunrise, both on the same arc, so each half of
    // the day gets the whole dial. Hour ticks sit on a ring along the border, where a line
    // from the dial's centre through the hand's path meets it, so the hand always points
    // at the right hour, however long the day is.

    /** Which body is the hand and how far along its half it is (0 at its rise, 1 at its set). */
    function clockHand(tm) {
        return SH.clockHand(tm.m, tm.sr, tm.ss);
    }

    // 3x5 digits, one bit per pixel, top row first.
    const DIGITS = [
        "111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
        "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111",
    ];

    function drawDigits(text, x, y, col) {
        ctx.fillStyle = col;
        for (let i = 0; i < text.length; i++) {
            const g = DIGITS[text.charCodeAt(i) - 48];
            if (!g) continue;
            for (let b = 0; b < 15; b++) if (g[b] === "1") ctx.fillRect(x + i * 4 + (b % 3), y + Math.floor(b / 3), 1, 1);
        }
    }

    function drawClock(tm, pal) {
        if (W < 60 || H < 24) return;
        const { m, sr, ss } = tm;
        const hand = clockHand(tm);
        const dayLen = ss - sr;
        const span = hand.day ? dayLen : 1440 - dayLen;
        const start = hand.day ? sr : ss;
        const cx = W / 2;
        const cy = Math.round(H * 0.62);
        // The ring hugs the left, top and right edges.
        const ring = (q, inset) => {
            const th = Math.atan2(Math.sin(Math.PI * q), 2 * q - 1);
            return { x: cx + (cx - 2 - inset) * Math.cos(th), y: cy - (cy - 2 - inset) * Math.sin(th) };
        };
        const dark = pal.light < 0.5;
        const ink = hand.day ? [255, 250, 232] : [214, 224, 255];
        const shadow = `rgba(16,20,36,${dark ? 0.35 : 0.45})`;
        const dot = (x, y, w, h, a) => {
            ctx.fillStyle = shadow;
            ctx.fillRect(Math.round(x) + 1, Math.round(y) + 1, w, h);
            ctx.fillStyle = rgba(ink, a);
            ctx.fillRect(Math.round(x), Math.round(y), w, h);
        };

        // A dotted ring for the current half.
        ctx.fillStyle = rgba(ink, 0.4);
        for (let i = 0; i <= 120; i += 2) {
            const r = ring(i / 120, 0);
            ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, 1);
        }

        // Hour ticks, with a label every three hours.
        const labels = H >= 40;
        const twelve = settings.clockFormat === "12h";
        for (let h = 0; h < 24; h++) {
            const q = SH.clockHourQ(h, start, span);
            if (q > 1) continue;
            const major = h % 3 === 0;
            const t = ring(q, 0);
            dot(t.x, t.y, major ? 2 : 1, major ? 2 : 1, major ? 0.85 : 0.6);
            if (!labels || !major || q < 0.03 || q > 0.97) continue;
            const txt = twelve ? String(((h + 11) % 12) + 1) : String(h).padStart(2, "0");
            const l = ring(q, 7);
            const w = txt.length * 4 - 1;
            const lx = Math.round(clamp(l.x - w / 2, 2, W - w - 2));
            const ly = Math.round(clamp(l.y - 2, 2, H - 7));
            const near = Math.abs(m - h * 60) < 30 || Math.abs(m - h * 60) > 1410;
            drawDigits(txt, lx + 1, ly + 1, shadow);
            drawDigits(txt, lx, ly, rgba(ink, near ? 1 : 0.75));
        }

        // Sunrise and sunset mark the ends of each half.
        for (const q of [0, 1]) {
            const t = ring(q, 0);
            ctx.fillStyle = "rgba(255,170,90,0.85)";
            ctx.fillRect(Math.round(t.x) - (q ? 1 : 0), Math.round(t.y) - 2, 2, 2);
        }

        // The hand's tip on the ring, and a dotted line to it from the sun or moon.
        const tip = ring(hand.q, 0);
        const body = arcPoint(hand.q);
        const tipCol = hand.day ? [255, 214, 64] : [236, 236, 214];
        ctx.fillStyle = rgba(tipCol, 0.35);
        const n = Math.max(1, Math.round(Math.hypot(tip.x - body.x, tip.y - body.y) / 2));
        for (let i = 1; i < n; i++) {
            if (i % 2) continue;
            ctx.fillRect(Math.round(body.x + ((tip.x - body.x) * i) / n), Math.round(body.y + ((tip.y - body.y) * i) / n), 1, 1);
        }
        ctx.fillStyle = shadow;
        ctx.fillRect(Math.round(tip.x) - 1, Math.round(tip.y) - 1 + 1, 3, 3);
        ctx.fillStyle = rgb(tipCol);
        ctx.fillRect(Math.round(tip.x) - 1, Math.round(tip.y) - 1, 3, 3);
    }

    // ---------- party mode ----------
    // A disco ball drops from the top, the scene dims like a club, coloured beams sweep
    // the floor and reflections drift across everything, all on a 120 BPM beat that
    // companions.js and audio.js follow too. Colours change at most twice a second and there is
    // no full-screen flash; with reduced motion they change every four beats instead.
    const PARTY_DROP = 1.6; // seconds for the ball to come down
    const PARTY_BEAT_MS = 500; // 120 BPM
    const PARTY_COLOURS = [[255, 64, 160], [64, 200, 255], [255, 220, 64], [150, 90, 255], [64, 255, 150], [255, 120, 40]];
    let partyT = 0;
    let partyStart = 0;
    let partyBall = null;
    let partyKick = 0;
    let partySpin = 0;
    let partyLastT = 0;

    /** Beat number and how far into it we are; shared with companions.js through PW_SCENE. */
    function partyBeat() {
        const b = Math.max(0, performance.now() - partyStart) / PARTY_BEAT_MS;
        return { beat: Math.floor(b), phase: b - Math.floor(b) };
    }

    function drawParty() {
        const e = partyT * partyT * (3 - 2 * partyT); // ease in and out
        const mode = motionMode();
        const calm = mode !== "full";
        const { beat, phase } = partyBeat();
        const step = calm ? Math.floor(beat / 4) : beat;
        const now = performance.now() / 1000;
        const dt = Math.min(0.1, Math.max(0, now - (partyLastT || now)));
        partyLastT = now;
        partyKick = Math.max(0, partyKick - dt);
        partySpin += dt * (mode === "still" ? 0 : 4 + partyKick * 8);
        const sweep = mode === "still" ? 0 : now * (calm ? 0.25 : 0.7);

        // The club: dim everything.
        ctx.fillStyle = `rgba(14,6,34,${(0.5 * e).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);

        const r = Math.max(4, Math.round(H * 0.075));
        const bx = Math.round(W / 2);
        const by = Math.round(lerp(-r - 2, Math.max(r + 3, H * 0.2), e));
        partyBall = e > 0.9 ? { x: bx, y: by, r } : null;

        // Beams from the ball, sweeping the floor.
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const beams = 6;
        const len = H * 1.3;
        for (let i = 0; i < beams; i++) {
            const a = Math.PI / 2 + Math.sin(sweep + i * 1.1) * 1.15;
            const w = 0.09;
            const col = PARTY_COLOURS[(i + step) % PARTY_COLOURS.length];
            ctx.fillStyle = rgba(col, 0.12 * e);
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(a - w) * len, by + Math.sin(a - w) * len);
            ctx.lineTo(bx + Math.cos(a + w) * len, by + Math.sin(a + w) * len);
            ctx.closePath();
            ctx.fill();
        }
        // Spots on the ground where three of the beams land.
        for (let i = 0; i < 3; i++) {
            const sx = Math.round(W / 2 + Math.sin(sweep * 1.3 + i * 2.1) * W * 0.38);
            const gy = surfaceAt(clamp(sx, 0, W - 1));
            const col = PARTY_COLOURS[(i * 2 + step) % PARTY_COLOURS.length];
            const pulse = calm ? 1 : 0.75 + 0.25 * Math.cos(phase * Math.PI * 2);
            ctx.fillStyle = rgba(col, 0.32 * e * pulse);
            ctx.fillRect(sx - 7, gy - 1, 14, 2);
            ctx.fillRect(sx - 5, gy - 2, 10, 1);
            ctx.fillRect(sx - 5, gy + 1, 10, 1);
        }
        // Mirror reflections drifting across the scene.
        const dots = Math.round((W * H) / 160);
        for (let i = 0; i < dots; i++) {
            const h1 = Math.sin(i * 12.9898) * 43758.5453;
            const h2 = Math.sin(i * 78.233) * 12543.123;
            const fx = h1 - Math.floor(h1), fy = h2 - Math.floor(h2);
            const x = Math.floor((((fx * W + partySpin * 6) % W) + W) % W);
            const y = Math.floor(fy * H);
            const tw = 0.5 + 0.5 * Math.sin(now * 5 + i);
            const col = i % 3 === 0 ? PARTY_COLOURS[(i + step) % PARTY_COLOURS.length] : [255, 255, 255];
            ctx.fillStyle = rgba(col, 0.55 * e * tw);
            ctx.fillRect(x, y, 1, 1);
        }
        ctx.restore();

        // The ball on its string: mirrored facets that turn, lit from the top left.
        ctx.fillStyle = "rgba(170,170,180,0.8)";
        ctx.fillRect(bx, 0, 1, Math.max(0, by - r));
        const glintFacet = step % 7;
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                const nx = (dx + 0.5) / r, ny = (dy + 0.5) / r;
                const d2 = nx * nx + ny * ny;
                if (d2 > 1) continue;
                const fu = Math.floor((dx + partySpin * 2) / 2), fv = Math.floor(dy / 2);
                const facet = (((fu + fv) % 3) + 3) % 3;
                const shade = 1.05 - 0.35 * (nx + ny + 1) / 2 - 0.15 * d2;
                let c = mul([[214, 218, 228], [160, 166, 182], [118, 124, 142]][facet], shade);
                if (d2 > 0.78) c = mul(c, 0.7);
                if (((fu + fv * 5) % 7 + 7) % 7 === glintFacet && d2 < 0.7) c = mix(c, PARTY_COLOURS[step % PARTY_COLOURS.length], 0.6);
                ctx.fillStyle = rgb(c);
                ctx.fillRect(bx + dx, by + dy, 1, 1);
            }
        }
        // A star glint on the beat.
        if (!calm && phase < 0.25 && e > 0.9) {
            const gx = bx - Math.round(r * 0.4), gy = by - Math.round(r * 0.4);
            ctx.fillStyle = "rgba(255,255,255,0.9)";
            ctx.fillRect(gx, gy - 2, 1, 5);
            ctx.fillRect(gx - 2, gy, 5, 1);
        }
    }

    function drawCelestial(tm, pal) {
        const { m, sr, ss } = tm;
        const vis = clamp(1 - cur.cloud * 0.85 - cur.fog * 0.5, 0.06, 1);
        const arcTop = Math.max(2, Math.round(H * 0.08));
        const arcBottom = Math.round(H * 0.62);
        let sunInfo = null;
        lastSun = null;
        lastMoon = null;

        // Moon: real position from the location and time (rises, sets, can be up by day).
        // With the clock dial on, it is the night hand instead: it runs the sun's arc from
        // sunset to sunrise, and the daytime moon is hidden so there is one hand at a time.
        const loc = location();
        const mp = AS.moonPosition(tm.ms, loc.lat, loc.lon);
        const hand = settings.clock ? clockHand(tm) : null;
        if (hand ? !hand.day : mp.altitude > -0.15) {
            let x, y;
            if (hand) {
                ({ x, y } = arcPoint(hand.q));
            } else {
                let fx;
                if (loc.lat >= 0) fx = 0.5 + (mp.azimuth / Math.PI) * 0.8;
                else {
                    let a = mp.azimuth + Math.PI;
                    if (a > Math.PI) a -= 2 * Math.PI;
                    fx = 0.5 - (a / Math.PI) * 0.8;
                }
                x = Math.round(W * clamp(fx, 0.04, 0.96));
                y = Math.round(arcBottom - clamp((mp.altitude / (Math.PI / 2)) * 1.7, -0.4, 1) * (arcBottom - arcTop));
            }
            const r = Math.max(3, Math.round(Math.min(W, H) * 0.065));
            const ph = AS.moonIllumination(tm.ms).phase;
            const k = Math.cos(2 * Math.PI * ph);
            const flip = loc.lat < 0 ? -1 : 1; // the lit side is mirrored south of the equator
            ctx.globalAlpha = vis * (1 - pal.light * 0.55);
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    const nx = ((dx + 0.5) / r) * flip, ny = (dy + 0.5) / r;
                    if (nx * nx + ny * ny > 1) continue;
                    const w = Math.sqrt(1 - ny * ny);
                    const isLit = ph < 0.5 ? nx > k * w : nx < -k * w;
                    if (isLit) ctx.fillStyle = (dx + dy) % 5 === 0 && Math.abs(dx) < r - 1 ? "rgb(206,206,190)" : "rgb(236,236,214)";
                    else ctx.fillStyle = "rgba(70,76,96,0.55)";
                    ctx.fillRect(x + dx, y + dy, 1, 1);
                    // As a clock hand, a faint rim keeps even a new moon in view.
                    if (hand && !isLit && nx * nx + ny * ny > 0.6) {
                        ctx.fillStyle = "rgba(200,210,236,0.45)";
                        ctx.fillRect(x + dx, y + dy, 1, 1);
                    }
                }
            }
            ctx.globalAlpha = 1;
            if (hand || mp.altitude > 0) lastMoon = { x, y, r };
        }

        // Sun on an arc from sunrise (left) to sunset (right).
        const pos = arcPoint;
        const p = (m - sr) / (ss - sr);
        if (p > -0.15 && p < 1.15) {
            const { x, y } = pos(p);
            const s = Math.max(4, Math.round(Math.min(W, H) * 0.12));
            const low = 1 - Math.sin(Math.PI * clamp(p, 0, 1));
            const body = mix([255, 214, 64], [255, 140, 56], low * low);
            const x0 = x - (s >> 1), y0 = y - (s >> 1);
            ctx.globalAlpha = vis * 0.18;
            ctx.fillStyle = rgb(body);
            ctx.fillRect(x0 - 3, y0 - 3, s + 6, s + 6);
            ctx.globalAlpha = vis * 0.3;
            ctx.fillRect(x0 - 2, y0 - 2, s + 4, s + 4);
            ctx.globalAlpha = vis;
            ctx.fillStyle = rgb(mul(body, 0.7));
            ctx.fillRect(x0 - 1, y0 - 1, s + 2, s + 2);
            ctx.fillStyle = rgb(body);
            ctx.fillRect(x0, y0, s, s);
            ctx.fillStyle = rgb(mix(body, [255, 255, 220], 0.55));
            ctx.fillRect(x0, y0, Math.max(1, s >> 2), 1);
            ctx.fillRect(x0, y0, 1, Math.max(1, s >> 2));
            ctx.globalAlpha = 1;
            if (p > 0.03 && p < 0.97) sunInfo = { x, y, vis };
            if (p > 0 && p < 1) lastSun = { x, y, r: (s >> 1) + 1 };
        }
        return sunInfo;
    }

    // ---------- sizing ----------
    function resetParticles() {
        drops = []; flakes = []; hail = []; splashes = []; streaks = []; bits = []; showers = [];
        initialized = false;
        updatePrecip(0);
        initialized = true;
    }

    function resize() {
        PS = clamp(settings.pixelSize || 3, 2, 6);
        const nW = Math.max(0, Math.ceil(document.body.clientWidth / PS));
        const nH = Math.max(0, Math.ceil(document.body.clientHeight / PS));
        if (nW === W && nH === H) return;
        W = nW;
        H = nH;
        canvas.width = W;
        canvas.height = H;
        canvas.style.width = W * PS + "px";
        canvas.style.height = H * PS + "px";
        if (W > 0 && H > 0) {
            genTerrain();
            populateClouds();
            resetParticles();
            if (motionMode() === "still") settle();
            drawNow();
        }
    }
    new ResizeObserver(resize).observe(document.body);

    // ---------- UI overlay ----------
    const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const PRETTY = {
        clear: "Clear", "mainly-clear": "Mainly clear", "partly-cloudy": "Partly cloudy", overcast: "Overcast",
        fog: "Fog", drizzle: "Drizzle", "light-rain": "Light rain", rain: "Rain", "heavy-rain": "Heavy rain",
        "light-snow": "Light snow", snow: "Snow", "heavy-snow": "Heavy snow", thunderstorm: "Thunderstorm",
        hail: "Hail", rainbow: "Rainbow", aurora: "Northern lights", "aurora-storm": "Aurora storm",
    };

    const iconCache = {};
    /** 10x10 pixel-art forecast icon as a data URL (allowed by the CSP's img-src). */
    function iconUrl(kind, isDay) {
        const key = kind + (isDay ? "d" : "n");
        if (iconCache[key]) return iconCache[key];
        const c = document.createElement("canvas");
        c.width = c.height = 10;
        const g = c.getContext("2d");
        const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
        const sun = (x, y, s) => { R(x - 1, y - 1, s + 2, s + 2, "#b8860b"); R(x, y, s, s, "#ffd640"); };
        const moon = (x, y) => { R(x + 1, y, 3, 1, "#eee8c8"); R(x, y + 1, 2, 3, "#eee8c8"); R(x + 1, y + 4, 3, 1, "#eee8c8"); };
        const cloud = (y, col, sh) => { R(3, y, 3, 1, col); R(2, y + 1, 6, 1, col); R(1, y + 2, 8, 1, col); R(1, y + 3, 8, 1, sh); };
        switch (kind) {
            case "clear": isDay ? sun(3, 3, 4) : moon(3, 2); break;
            case "partly": isDay ? sun(5, 1, 3) : moon(5, 0); cloud(4, "#f2f4f8", "#b8c0cc"); break;
            case "cloud": cloud(3, "#d8dce4", "#9aa2b0"); break;
            case "fog": R(1, 3, 8, 1, "#c8ccd4"); R(2, 5, 7, 1, "#b0b6c0"); R(1, 7, 8, 1, "#c8ccd4"); break;
            case "rain": cloud(1, "#b8bec8", "#808894"); R(2, 6, 1, 2, "#7ab4ff"); R(5, 7, 1, 2, "#7ab4ff"); R(7, 6, 1, 2, "#7ab4ff"); break;
            case "snow": cloud(1, "#d8dce4", "#9aa2b0"); R(2, 6, 1, 1, "#fff"); R(4, 7, 1, 1, "#fff"); R(6, 6, 1, 1, "#fff"); R(7, 8, 1, 1, "#fff"); break;
            case "thunder": cloud(1, "#7c8290", "#5a606c"); R(5, 5, 2, 1, "#ffe14a"); R(4, 6, 2, 1, "#ffe14a"); R(5, 7, 1, 2, "#ffe14a"); break;
        }
        iconCache[key] = c.toDataURL();
        return iconCache[key];
    }

    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }

    function forecastCell(label, code, isDay, main, sub) {
        const cell = el("div", "cell");
        cell.appendChild(el("span", "t", label));
        const img = el("img");
        img.src = iconUrl(SH.iconKind(code), isDay);
        img.alt = SH.describeCode(code);
        img.title = SH.describeCode(code);
        cell.appendChild(img);
        cell.appendChild(el("b", null, main));
        if (sub) cell.appendChild(el("i", null, sub));
        return cell;
    }

    function drawSparkline(parent, hours) {
        if (!hours || hours.length < 2) return;
        const slice = hours.slice(0, 12);
        const w = 156, h = 28;
        const c = el("canvas", "sparkline");
        c.width = w;
        c.height = h;
        const g = c.getContext("2d");
        const temps = slice.map((x) => x.temp);
        const minT = Math.min(...temps);
        const maxT = Math.max(...temps);
        const span = Math.max(1, maxT - minT);
        const stepX = w / slice.length;
        // Precipitation probability bars underneath.
        slice.forEach((hr, i) => {
            const pop = hr.pop || 0;
            if (pop >= 10) {
                const bh = Math.max(1, Math.round((pop / 100) * (h * 0.55)));
                g.fillStyle = "rgba(110, 175, 255, 0.45)";
                g.fillRect(Math.round(i * stepX + 1), h - bh, Math.max(2, Math.floor(stepX - 2)), bh);
            }
        });
        // Crisp pixel temperature curve.
        g.fillStyle = "#ffd65c";
        slice.forEach((hr, i) => {
            const x = Math.round(i * stepX + stepX / 2);
            const y = Math.round(h - 4 - ((hr.temp - minT) / span) * (h - 9));
            g.fillRect(x - 1, y - 1, 2, 2);
            if (i > 0) {
                const px = Math.round((i - 1) * stepX + stepX / 2);
                const py = Math.round(h - 4 - ((slice[i - 1].temp - minT) / span) * (h - 9));
                const steps = Math.max(Math.abs(x - px), Math.abs(y - py));
                for (let s = 1; s < steps; s++) {
                    g.fillRect(Math.round(lerp(px, x, s / steps)), Math.round(lerp(py, y, s / steps)), 1, 1);
                }
            }
        });
        const wrap = el("div", "sparkline-wrap");
        wrap.appendChild(c);
        parent.appendChild(wrap);
    }

    function buildDetails() {
        const det = $("details");
        det.textContent = "";
        if (!data) return;
        const off = utcOffsetMs();
        const hm = (s) => (s ? String(s).slice(11, 16) : "–");
        const hmMs = (ms) => (ms ? new Date(ms + off).toISOString().slice(11, 16) : "–");
        const loc = location();
        const tm = timeState();
        const mt = AS.moonTimes(tm.dayStart, loc.lat, loc.lon);
        const phase = AS.phaseName(AS.moonIllumination(Date.now()).phase);
        const moonText = mt.alwaysUp ? "up all day" : mt.alwaysDown ? "down all day" : `${hmMs(mt.rise)} ↑  ${hmMs(mt.set)} ↓`;
        const windText = SH.formatWind(data.windSpeed, settings.windUnits, data.units);

        const rows = [
            ["Feels like", `${Math.round(data.feels)}${data.units}`],
            ["High / Low", data.tMax != null ? `${Math.round(data.tMax)}° / ${Math.round(data.tMin)}°` : "–"],
            ["Humidity", `${data.humidity}%`],
            ["Wind", `${windText} ${COMPASS[Math.round((data.windDir || 0) / 45) % 8]}`],
            ["Clouds", `${data.cloudCover}%`],
        ];
        if (data.pressure != null) rows.push(["Pressure", `${Math.round(data.pressure)} hPa`]);
        if (data.visibility != null && data.visibility < 10000) {
            rows.push(["Visibility", `${(data.visibility / 1000).toFixed(1)} km`]);
        }
        if (data.uv != null) {
            const max = data.uvMax != null ? ` (max ${Math.round(data.uvMax)})` : "";
            rows.push(["UV", `${Math.round(data.uv)} · ${SH.uvCategory(data.uv)}${max}`]);
        }
        if (data.aqi != null) rows.push(["Air", `${Math.round(data.aqi)} AQI · ${SH.aqiCategory(data.aqi)}`]);
        rows.push(["Sun", `${hm(data.sunrise)} ↑  ${hm(data.sunset)} ↓`]);
        rows.push(["Moon", `${moonText} · ${phase}`]);
        const shower = AS.meteorShower ? AS.meteorShower(new Date(Date.now() + off)) : null;
        if (shower) rows.push(["Meteors", `${shower.name} active`]);
        if (data.aurora > 0) {
            const kp = data.kp != null ? `Kp ${data.kp.toFixed(1)} · ` : "";
            rows.push(["Aurora", `${kp}${data.aurora > 0.6 ? "likely" : data.aurora > 0.25 ? "possible" : "faint chance"}`]);
        }
        const age = SH.formatAge(Date.now() - data.fetchedAt);
        rows.push(["Updated", offline ? `📴 offline · ${age}` : age === "just now" ? age : age.replace(" old", " ago")]);

        const grid = el("div", "grid");
        for (const [k, v] of rows) {
            grid.appendChild(el("span", "k", k));
            grid.appendChild(el("b", "v", v));
        }
        det.appendChild(grid);

        if (data.hours && data.hours.length) {
            drawSparkline(det, data.hours);
            det.appendChild(el("div", "fc-title", "Next hours"));
            const fc = el("div", "fc");
            for (const h of data.hours.slice(0, 6)) {
                const pop = h.pop != null && h.pop >= 10 ? `${h.pop}%` : "";
                fc.appendChild(forecastCell(h.time, h.code, h.isDay, `${Math.round(h.temp)}°`, pop));
            }
            det.appendChild(fc);
        }
        if (data.days && data.days.length) {
            det.appendChild(el("div", "fc-title", "Next days"));
            const fc = el("div", "fc");
            const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
            for (const d of data.days) {
                const day = names[new Date(d.date + "T12:00:00Z").getUTCDay()];
                fc.appendChild(forecastCell(day, d.code, true, `${Math.round(d.max)}°`, `${Math.round(d.min)}°`));
            }
            det.appendChild(fc);
        }
    }

    function updateOverlay() {
        const info = $("info");
        document.body.classList.toggle("theme-sky", settings.sky === "theme");
        if (data && settings.showInfo) {
            info.classList.remove("hidden");
            $("temp").textContent = `${Math.round(data.temp)}${data.units}`;
            $("desc").textContent = isForced()
                ? `${PRETTY[currentType] || currentType} (preview)`
                : data.description || SH.describeCode(data.code);
            const loc = data.location || {};
            const place = [loc.name, loc.country].filter(Boolean).join(", ");
            $("place").textContent = loc.approx ? `${place} (approx.)` : place;
            $("place").title = loc.approx
                ? "Approximate: detected from your IP address (a VPN moves it). Click to switch location."
                : "Click to switch location";
            if (data.terrain && data.terrain.why) $("place").title += `\nLandscape: ${data.terrain.biome} (${data.terrain.why})`;
        } else {
            info.classList.add("hidden");
        }
        info.classList.toggle("pinned", detailsPinned);

        const msg = $("msg");
        if (errorMsg) {
            msg.textContent = `⚠ ${errorMsg} — click to retry`;
            msg.className = "msg error";
        } else if (loading && !data) {
            msg.textContent = "Locating & fetching weather…";
            msg.className = "msg";
        } else if (loading) {
            msg.textContent = "Updating…";
            msg.className = "msg subtle";
        } else if (offline && data) {
            msg.textContent = `📴 offline · ${SH.formatAge(Date.now() - data.fetchedAt)}`;
            msg.className = "msg subtle";
        } else {
            msg.className = "msg hidden";
        }

        if (!$("details").classList.contains("hidden")) buildDetails();
    }

    // Details open while hovering the info block (or the panel itself).
    let hideTimer = null;
    function showDetails() {
        if (!data) return;
        clearTimeout(hideTimer);
        buildDetails();
        $("details").classList.remove("hidden");
    }
    function hideDetailsSoon() {
        if (detailsPinned) return;
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => $("details").classList.add("hidden"), 250);
    }
    for (const id of ["info", "details"]) {
        $(id).addEventListener("mouseenter", showDetails);
        $(id).addEventListener("mouseleave", hideDetailsSoon);
    }
    $("info").addEventListener("click", (e) => {
        if (e.target && e.target.id === "place") return;
        detailsPinned = !detailsPinned;
        $("info").classList.toggle("pinned", detailsPinned);
        if (detailsPinned) showDetails();
        else $("details").classList.add("hidden");
    });
    $("msg").addEventListener("click", () => { if (errorMsg || offline) vscode.postMessage({ type: "refresh" }); });
    $("place").addEventListener("click", () => vscode.postMessage({ type: "setLocation" }));
    if (reduceMq && reduceMq.addEventListener) reduceMq.addEventListener("change", () => { last = -1; });

    // ---------- messages ----------
    window.addEventListener("message", (e) => {
        const m = e.data;
        if (!m) return;
        if (m.type === "exportPng") {
            const out = document.createElement("canvas");
            const scale = Math.max(2, PS);
            out.width = W * scale;
            out.height = H * scale;
            const og = out.getContext("2d");
            og.imageSmoothingEnabled = false;
            og.drawImage(canvas, 0, 0, out.width, out.height);
            vscode.postMessage({ type: "savedPng", dataUrl: out.toDataURL("image/png") });
            return;
        }
        if (m.type !== "state") return;
        const prev = settings;
        settings = { ...settings, ...m.settings };
        loading = m.loading;
        offline = !!m.offline;
        errorMsg = m.error || null;
        const newData = m.data;
        const newSeed = newData
            ? `${newData.location.lat.toFixed(2)},${newData.location.lon.toFixed(2)},${(newData.terrain || {}).biome || ""}`
            : "";
        data = newData || data;

        const { type, t } = computeTarget();
        currentType = type;
        target = t;
        if (!initialized || !seedKey) {
            Object.assign(cur, target);
            if (target.snow > 0.05 || (data && tempC() < -2)) snowCover = Math.max(snowCover, 0.5);
        }
        if (prev.pixelSize !== settings.pixelSize) { W = 0; H = 0; resize(); }
        if ((newSeed && newSeed !== seedKey) || prev.biome !== settings.biome || prev.prop !== settings.prop) {
            if (newSeed) seedKey = newSeed;
            if (W > 0) { genTerrain(); populateClouds(); }
        }
        if (prev.motion !== settings.motion) last = -1;
        if (motionMode() === "still") {
            // Jump straight to the new weather in the frozen frame.
            Object.assign(cur, target);
            populateClouds();
            resetParticles();
            settle();
        }
        terrainKey = "";
        if (settings.party !== !!prev.party) {
            if (settings.party) partyStart = performance.now();
            if (motionMode() === "still") partyT = settings.party ? 1 : 0;
        }
        if (window.PW_AUDIO) window.PW_AUDIO.configure({ enabled: settings.soundEnabled, volume: settings.soundVolume });
        if (window.PW_AUDIO && window.PW_AUDIO.party) window.PW_AUDIO.party(settings.party ? partyStart : null, PARTY_BEAT_MS);
        if (window.PW_COMPANIONS) window.PW_COMPANIONS.configure(m.companions || { enabled: false, list: [] });
        updateOverlay();
        drawNow();
    });

    // Small API for companions.js (the companions live in DOM elements on top).
    window.PW_SCENE = {
        size: () => ({ W, H, PS }),
        post: (msg) => vscode.postMessage(msg), // the one VS Code API handle, shared with companions.js
        groundAt: (x) => surfaceAt(x), // art-pixel y of the ground surface
        // Party mode: whether the ball is down, the beat, and the light colour for a slot.
        party: () => {
            const b = partyBeat();
            const step = motionMode() === "full" ? b.beat : Math.floor(b.beat / 4);
            return {
                on: !!settings.party && partyT > 0.6, beat: b.beat, phase: b.phase, calm: motionMode() !== "full",
                still: motionMode() === "still", colour: (i) => PARTY_COLOURS[(((i + step) % PARTY_COLOURS.length) + PARTY_COLOURS.length) % PARTY_COLOURS.length],
            };
        },
        env: () => ({
            night: lastEnv ? lastEnv.star > 0.6 : false,
            rain: cur.rain, snow: cur.snow, thunder: cur.thunder, wind: cur.wind * gust,
            snowCover, hot: tempC() > 30, tempC: tempC(), aurora: cur.aurora,
            uv: data ? data.uv : null, propX: prop ? prop.x : null,
            fog: cur.fog, hail: cur.hail, drizzle: cur.drizzle, rainbow: cur.rainbow, icy: cur.icy,
            light: lastEnv ? lastEnv.light : 1, season: currentSeason(), biome: currentBiome(),
            // Coastal scenes turn to sea on the right; walkers stay on the sand.
            shoreX: currentBiome() === "coastal" ? Math.round(W * 0.47) : null,
        }),
        // Places to wait out the weather: the cabin or tent, trees, and cacti for shade.
        shelters: () => {
            const out = [];
            if (prop) out.push({ kind: prop.kind, x: prop.x });
            for (const t of trees) if (t.kind !== "rock" && t.kind !== "shrub") out.push({ kind: "tree", x: t.x });
            for (const c of cacti) out.push({ kind: "cactus", x: c.x });
            return out;
        },
        // Puddles that hold water now (the same rule drawPuddles uses), or ice.
        puddles: () => {
            const wet = clamp(cur.rain * 2 + (data && data.recentRain ? 0.55 : 0), 0, 1);
            const icy = cur.icy > 0.5 || (wet > 0.1 && tempC() <= 0);
            if (wet < 0.08 && !icy) return [];
            return puddles
                .filter((p) => !(snowCover * (1 - (snowClear[p.x] || 0)) > 0.45 && !icy))
                .map((p) => ({ x: p.x + p.w / 2, w: p.w, icy }));
        },
        targets: () => {
            const out = [];
            for (const f of fireflies) out.push({ kind: "firefly", x: f.x, y: f.y });
            for (const b of bits) if (b.land) out.push({ kind: "leaf", x: b.x, y: b.y });
            return out;
        },
        motion: () => motionMode(),
        clearSnow: (x, r) => clearSnowAt(x, r, 0.6),
        splash: (x) => groundTap(x, surfaceAt(x)),
    };

    setInterval(updateOverlay, 30000);
    resize();
    vscode.postMessage({ type: "ready" });
    requestAnimationFrame(frame);
})();
