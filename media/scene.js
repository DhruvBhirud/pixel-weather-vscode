// Pixel Weather — webview renderer.
// Draws a low-resolution procedural landscape onto a canvas that is scaled up
// with nearest-neighbour filtering. Weather is a set of continuous parameters
// (cloud, gloom, rain, snow, hail, thunder, fog, wind) that ease toward the
// target derived from live data, so changes blend in instead of popping.
(function () {
    "use strict";

    const vscode = acquireVsCodeApi();
    const canvas = document.getElementById("scene");
    const ctx = canvas.getContext("2d");
    const $ = (id) => document.getElementById(id);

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
    let settings = { pixelSize: 3, showInfo: true, forceWeather: "auto", forceTime: "auto", sky: "realistic" };
    let data = null;
    let loading = false;
    let errorMsg = null;
    let initialized = false;
    let seedKey = "";

    const saved = vscode.getState() || {};
    let snowCover = saved.snowCover || 0;

    const ZERO = { cloud: 0.15, gloom: 0, rain: 0, snow: 0, hail: 0, thunder: 0, fog: 0, drizzle: 0, icy: 0, wind: 8 };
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
    };
    const PRECIP_OR_FOG = new Set(["fog", "drizzle", "light-rain", "rain", "heavy-rain",
        "light-snow", "snow", "heavy-snow", "thunderstorm", "hail", "overcast"]);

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

    function computeTarget() {
        const forced = settings.forceWeather && settings.forceWeather !== "auto";
        const type = forced ? settings.forceWeather : data ? typeForCode(data.code) : "partly-cloudy";
        const base = TYPES[type] || TYPES["partly-cloudy"];
        const t = { ...ZERO, gloom: 0, ...base };
        if (data && !forced) {
            const cc = clamp((data.cloudCover || 0) / 100, 0, 1);
            t.cloud = PRECIP_OR_FOG.has(type) ? Math.max(base.cloud, cc) : cc;
            if (data.visibility != null && data.visibility < 1500) {
                t.fog = Math.max(t.fog, (1 - data.visibility / 1500) * 0.9);
            }
            if (data.code === 56 || data.code === 57 || data.code === 66 || data.code === 67) t.icy = 1;
            // Measured precipitation nudges intensity up for unusually heavy hours.
            if (t.rain > 0 && data.rain > 0) t.rain = clamp(Math.max(t.rain, data.rain / 6), 0, 1);
            if (t.snow > 0 && data.snowfall > 0) t.snow = clamp(Math.max(t.snow, data.snowfall / 3), 0, 1);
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
        if (forced && (type === "thunderstorm" || type === "heavy-rain")) t.wind = Math.sign(t.wind) * Math.max(Math.abs(t.wind), 25);
        return { type, t };
    }

    let currentType = "partly-cloudy";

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
    function timeState() {
        let sr = data ? parseHM(data.sunrise) : NaN;
        let ss = data ? parseHM(data.sunset) : NaN;
        if (!(sr < ss)) {
            sr = 390;
            ss = 1110;
        }
        let m;
        switch (settings.forceTime) {
            case "dawn": m = sr + 5; break;
            case "day": m = sr + (ss - sr) * 0.35; break;
            case "dusk": m = ss - 5; break;
            case "night": m = ((ss + sr + 1440) / 2) % 1440; break;
            default: {
                const off = data ? data.utcOffset * 1000 : -new Date().getTimezoneOffset() * 60000;
                const now = new Date(Date.now() + off);
                m = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
            }
        }
        return { m, sr, ss };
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

    function moonPhase() {
        const ref = Date.UTC(2000, 0, 6, 18, 14);
        const p = ((Date.now() - ref) / 86400000 / 29.530588853) % 1;
        return p < 0 ? p + 1 : p;
    }

    function themeBg() {
        const v = getComputedStyle(document.documentElement)
            .getPropertyValue("--vscode-sideBar-background").trim() ||
            getComputedStyle(document.documentElement).getPropertyValue("--vscode-editor-background").trim();
        const m = v.match(/^#([0-9a-f]{6})/i);
        if (m) {
            const n = parseInt(m[1], 16);
            return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        }
        const r = v.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return r ? [+r[1], +r[2], +r[3]] : [30, 30, 34];
    }

    // ---------- terrain ----------
    let back = [], front = [], hills = [], stars = [];
    let backMax = 1, frontMax = 1;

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
        const loc = data && data.location;
        const seed = loc ? Math.round(loc.lat * 1000) * 31 + Math.round(loc.lon * 1000) : 1337;
        const rnd = mulberry32(seed);
        back = ridge(rnd, 26, H * 0.32, H * 0.55, 0.55, 1.1, 2);
        front = ridge(rnd, 18, H * 0.18, H * 0.36, 0.5, 1.0, 2);
        const f1 = lerp(0.04, 0.09, rnd()), f2 = lerp(0.12, 0.2, rnd());
        const p1 = rnd() * 6, p2 = rnd() * 6;
        const hb = Math.max(2, H * 0.09);
        hills = new Array(W);
        for (let x = 0; x < W; x++) {
            hills[x] = Math.max(1, Math.round(hb + Math.sin(x * f1 + p1) * H * 0.03 + Math.sin(x * f2 + p2) * H * 0.015));
        }
        backMax = Math.max(1, ...back);
        frontMax = Math.max(1, ...front);
        stars = [];
        const n = Math.round((W * H) / 90);
        for (let i = 0; i < n; i++) {
            stars.push({ x: Math.floor(rnd() * W), y: Math.floor(rnd() * H * 0.6), ph: rnd() * 6.28, b: 0.4 + rnd() * 0.6 });
        }
        terrainKey = "";
    }

    const tCanvas = document.createElement("canvas");
    const tctx = tCanvas.getContext("2d");
    let terrainKey = "";

    function renderTerrain(env) {
        const key = [W, H, Math.round(env.light * 40), Math.round(snowCover * 30), Math.round(env.gloomAmt * 10),
            Math.round(cur.fog * 10), env.skyBot.map((v) => v >> 3).join("."), env.tint.map((v) => v >> 3).join(".")].join("|");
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
        const layers = [
            { h: back, base: [128, 140, 166], rim: [184, 194, 214], snow: [238, 242, 250], aerial: 0.35, fog: 0.55, cap: backMax * (capBase - 0.4 * snowCover) },
            { h: front, base: [84, 94, 116], rim: [128, 138, 160], snow: [226, 232, 242], aerial: 0.14, fog: 0.4, cap: frontMax * (capBase + 0.04 - 0.5 * snowCover) },
            { h: hills, base: [52, 60, 74], rim: [84, 94, 110], snow: [220, 226, 236], aerial: 0, fog: 0.22, cap: Infinity },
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
            const groundSnow = ly.cap === Infinity ? Math.round(snowCover * 3) : 0;
            for (let x = 0; x < W; x++) {
                const h = hs[x];
                if (h <= 0) continue;
                const top = H - h;
                // Slope over a wider window so the 2-column jitter doesn't stripe the faces.
                const slope = hs[Math.min(W - 1, x + 3)] - hs[Math.max(0, x - 3)];
                const face = slope > 1 ? "up" : slope < -1 ? "down" : "flat";
                tctx.fillStyle = cols[face];
                tctx.fillRect(x, top, 1, h);
                let snowDepth = 0;
                if (ly.cap !== Infinity && h > ly.cap) snowDepth = Math.min(h, Math.round(h - ly.cap) + (x & 1));
                if (groundSnow > 0) snowDepth = groundSnow;
                if (snowDepth > 0) {
                    tctx.fillStyle = face === "down" ? cols.snowShade : cols.snow;
                    tctx.fillRect(x, top, 1, snowDepth);
                }
                tctx.fillStyle = snowDepth > 0 ? cols.snow : cols.rim;
                tctx.fillRect(x, top, 1, 1);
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
            speed: near ? rand(1.4, 1.8) : rand(0.7, 1.0), alpha: 1, fading: false,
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
            c.x += v * c.speed * dt;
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
    let gust = 1;

    function surfaceAt(x) {
        const xi = clamp(Math.floor(x), 0, W - 1);
        return H - (hills[xi] || 0);
    }

    function updatePrecip(dt) {
        const slant = clamp((cur.wind * gust) * 0.012, -0.7, 0.7);
        const ext = Math.ceil(Math.abs(slant) * H) + 2;
        const spawnX = () => (slant > 0 ? rand(-ext, W) : rand(0, W + ext));

        // Rain / drizzle
        const rainWant = Math.round(cur.rain * W * (cur.drizzle > 0.5 ? 0.5 : 0.9));
        while (drops.length < rainWant) {
            drops.push({
                x: spawnX(), y: initialized ? rand(-H * 0.3, 0) : rand(-H, H),
                vy: rand(55, 80) * (cur.drizzle > 0.5 ? 0.6 : 1) * (0.6 + 0.4 * H / 60),
                len: cur.drizzle > 0.5 ? 1 : 2 + (Math.random() < 0.4 ? 1 : 0),
            });
            if (drops.length > 2000) break;
        }
        for (let i = drops.length - 1; i >= 0; i--) {
            const d = drops[i];
            d.y += d.vy * dt;
            d.x += d.vy * slant * dt;
            if (d.y >= surfaceAt(d.x)) {
                if (Math.random() < 0.35) {
                    splashes.push({ x: d.x, y: surfaceAt(d.x) - 1, vx: rand(-12, 12), vy: rand(-22, -10), life: 0.25 });
                }
                if (drops.length > rainWant) drops.splice(i, 1);
                else { d.x = spawnX(); d.y = rand(-6, 0); }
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
        const snowWant = Math.round(cur.snow * W * 0.8);
        while (flakes.length < snowWant) {
            flakes.push({
                x: spawnX(), y: initialized ? rand(-H * 0.2, 0) : rand(-H, H),
                vy: rand(6, 14) * (0.6 + 0.4 * H / 60), ph: rand(0, 6.28), sz: Math.random() < 0.12 ? 2 : 1,
            });
            if (flakes.length > 2000) break;
        }
        for (let i = flakes.length - 1; i >= 0; i--) {
            const f = flakes[i];
            f.y += f.vy * dt;
            f.x += (Math.sin(time * 1.6 + f.ph) * 4 + cur.wind * gust * 0.12) * dt;
            if (f.y >= surfaceAt(f.x)) {
                if (flakes.length > snowWant) flakes.splice(i, 1);
                else { f.x = spawnX(); f.y = rand(-4, 0); }
            }
        }

        // Hail: fast, bounces once.
        const hailWant = Math.round(cur.hail * W * 0.35);
        while (hail.length < hailWant) {
            hail.push({ x: spawnX(), y: rand(-H * 0.3, 0), vy: rand(90, 120), bounced: false, life: 1 });
            if (hail.length > 800) break;
        }
        for (let i = hail.length - 1; i >= 0; i--) {
            const h = hail[i];
            h.vy += (h.bounced ? 200 : 0) * dt;
            h.y += h.vy * dt;
            h.x += (h.vy > 0 ? h.vy * slant * 0.5 : 6) * dt;
            const s = surfaceAt(h.x);
            if (!h.bounced && h.y >= s) { h.bounced = true; h.y = s - 1; h.vy = -h.vy * 0.25; }
            else if (h.bounced && h.y >= s) {
                if (hail.length > hailWant) hail.splice(i, 1);
                else { h.x = spawnX(); h.y = rand(-6, 0); h.vy = rand(90, 120); h.bounced = false; }
            }
        }
    }

    // ---------- lightning ----------
    let flash = 0;
    let bolt = null;
    let nextStrike = 3;
    let secondFlash = -1;

    function strike(deckBottom) {
        flash = 1;
        secondFlash = 0.12;
        let x = Math.floor(rand(W * 0.1, W * 0.9));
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
        if (last < 0) last = now - FRAME; // draw on the very first frame
        const elapsed = now - last;
        if (elapsed < FRAME - 1) return;
        last = now;
        if (W <= 0 || H <= 0) return;
        step(Math.min(0.1, elapsed / 1000));
        draw();
    }

    function drawNow() {
        if (W > 0 && H > 0) draw();
    }

    let snowSaveT = 0;
    function step(dt) {
        time += dt;
        const k = Math.min(1, dt * 0.25);
        for (const key of ["cloud", "gloom", "rain", "snow", "hail", "thunder", "fog", "drizzle", "icy", "wind"]) {
            cur[key] += (target[key] - cur[key]) * k;
        }
        gust = 1 + 0.25 * Math.sin(time * 0.7) + 0.15 * Math.sin(time * 1.9 + 1);

        // Snow builds up while it snows and melts slowly when it is above freezing.
        const tC = tempC();
        if (cur.snow > 0.05) snowCover = clamp(snowCover + dt * cur.snow * 0.02, 0, 1);
        else if (tC > 1 || cur.rain > 0.2) snowCover = clamp(snowCover - dt * 0.006, 0, 1);
        snowSaveT += dt;
        if (snowSaveT > 5) { snowSaveT = 0; vscode.setState({ snowCover }); }

        updateClouds(dt);
        updatePrecip(dt);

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
        for (const b of birds) { b.x += b.v * dt; b.y += Math.sin(time * 2 + b.ph) * 0.05; }
        birds = birds.filter((b) => b.x > -20 && b.x < W + 20);

        // Shooting stars on clear nights.
        if (env && env.star > 0.7 && cur.cloud < 0.35) {
            shootTimer -= dt;
            if (shootTimer <= 0 && !shooting) {
                shooting = { x: rand(W * 0.2, W), y: rand(0, H * 0.25), vx: -rand(40, 70), vy: rand(12, 22), life: 0.6 };
                shootTimer = rand(12, 35);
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
        const env = { light, tint: pal.tint, skyBot, gloomAmt, star: pal.star, tempC: tempC() };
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
        const starA = pal.star * (1 - cur.cloud * 0.95) * (1 - cur.fog);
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

        drawCelestial(tm, env);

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
            ctx.fillStyle = rgb(deckC);
            for (let x = 0; x < W; x++) {
                const b = depth + 1.6 * Math.sin((x - deckOffset) * 0.27) + 1.2 * Math.sin((x - deckOffset * 0.6) * 0.11 + 1);
                if (b > 0) ctx.fillRect(x, 0, 1, Math.round(b));
            }
            ctx.fillStyle = rgb(mul(deckC, 0.85));
            for (let x = 0; x < W; x++) {
                const b = depth + 1.6 * Math.sin((x - deckOffset) * 0.27) + 1.2 * Math.sin((x - deckOffset * 0.6) * 0.11 + 1);
                if (b > 1) ctx.fillRect(x, Math.round(b) - 1, 1, 1);
            }
        }

        for (const c of clouds) if (!c.near) drawCloud(c, lit, shade, deep, rim);

        renderTerrain(env);
        ctx.drawImage(tCanvas, 0, 0);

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

        // Fog bands
        if (cur.fog > 0.03) {
            const fogC = rgb(mul([200, 204, 210], 0.35 + 0.65 * pal.light));
            ctx.fillStyle = fogC;
            ctx.globalAlpha = cur.fog * 0.25;
            ctx.fillRect(0, 0, W, H);
            for (let i = 0; i < 4; i++) {
                const cy = H * (0.5 + i * 0.13) + Math.sin(time * 0.25 + i * 1.7) * 2;
                const th = 2 + i;
                for (let dy = -th; dy <= th; dy++) {
                    ctx.globalAlpha = cur.fog * 0.35 * (1 - Math.abs(dy) / (th + 1));
                    const off = Math.round(time * (2 + i) * windDir()) % 12;
                    for (let x = -12 + off; x < W; x += 12) ctx.fillRect(x, Math.round(cy + dy), 9, 1);
                }
            }
            ctx.globalAlpha = 1;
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

        // Lightning
        if (bolt) {
            ctx.fillStyle = "rgb(255,255,225)";
            for (const p of bolt.pts) ctx.fillRect(p[0], p[1], 1, 1);
            ctx.fillStyle = "rgba(200,210,255,0.5)";
            for (const p of bolt.pts) { ctx.fillRect(p[0] - 1, p[1], 1, 1); ctx.fillRect(p[0] + 1, p[1], 1, 1); }
        }
        if (flash > 0.01) {
            ctx.fillStyle = `rgba(235,240,255,${(flash * 0.45).toFixed(2)})`;
            ctx.fillRect(0, 0, W, H);
        }
    }

    function drawCelestial(tm, env) {
        const { m, sr, ss } = tm;
        const vis = clamp(1 - cur.cloud * 0.85 - cur.fog * 0.5, 0.06, 1);
        const arcTop = Math.max(2, Math.round(H * 0.08));
        const arcBottom = Math.round(H * 0.62);
        const pos = (p) => ({
            x: Math.round(W * 0.1 + p * W * 0.8),
            y: Math.round(arcBottom - Math.sin(Math.PI * clamp(p, -0.2, 1.2)) * (arcBottom - arcTop)),
        });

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
        }

        const nightLen = 1440 - (ss - sr);
        const q = (((m - ss + 1440) % 1440)) / nightLen;
        if (q <= 1.1) {
            const { x, y } = pos(q);
            const r = Math.max(3, Math.round(Math.min(W, H) * 0.065));
            const ph = moonPhase();
            const k = Math.cos(2 * Math.PI * ph);
            ctx.globalAlpha = vis;
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    const nx = (dx + 0.5) / r, ny = (dy + 0.5) / r;
                    if (nx * nx + ny * ny > 1) continue;
                    const w = Math.sqrt(1 - ny * ny);
                    const lit = ph < 0.5 ? nx > k * w : nx < -k * w;
                    if (lit) ctx.fillStyle = (dx + dy) % 5 === 0 && Math.abs(dx) < r - 1 ? "rgb(206,206,190)" : "rgb(236,236,214)";
                    else ctx.fillStyle = "rgba(70,76,96,0.55)";
                    ctx.fillRect(x + dx, y + dy, 1, 1);
                }
            }
            ctx.globalAlpha = 1;
        }
    }

    // ---------- sizing ----------
    function resize() {
        PS = clamp(settings.pixelSize || 3, 2, 6);
        const cw = document.body.clientWidth;
        const ch = document.body.clientHeight;
        const nW = Math.max(0, Math.ceil(cw / PS));
        const nH = Math.max(0, Math.ceil(ch / PS));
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
            drops = []; flakes = []; hail = []; splashes = [];
            initialized = false;
            updatePrecip(0);
            initialized = true;
            drawNow();
        }
    }
    new ResizeObserver(resize).observe(document.body);

    // ---------- UI overlay ----------
    const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const PRETTY = {
        clear: "Clear", "mainly-clear": "Mainly clear", "partly-cloudy": "Partly cloudy", overcast: "Overcast",
        fog: "Fog", drizzle: "Drizzle", "light-rain": "Light rain", rain: "Rain", "heavy-rain": "Heavy rain",
        "light-snow": "Light snow", snow: "Snow", "heavy-snow": "Heavy snow", thunderstorm: "Thunderstorm", hail: "Hail",
    };

    function updateOverlay() {
        const info = $("info");
        const forced = settings.forceWeather && settings.forceWeather !== "auto";
        document.body.classList.toggle("theme-sky", settings.sky === "theme");
        if (data && settings.showInfo) {
            info.classList.remove("hidden");
            $("temp").textContent = `${Math.round(data.temp)}${data.units}`;
            $("desc").textContent = forced ? `${PRETTY[currentType] || currentType} (preview)` : data.description;
            const loc = data.location || {};
            $("place").textContent = [loc.name, loc.country].filter(Boolean).join(", ");
        } else {
            info.classList.add("hidden");
        }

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
        } else {
            msg.className = "msg hidden";
        }

        const det = $("details");
        if (data) {
            const ago = Math.max(0, Math.round((Date.now() - data.fetchedAt) / 60000));
            const hm = (s) => (s ? String(s).slice(11, 16) : "–");
            det.innerHTML = "";
            const rows = [
                ["Feels like", `${Math.round(data.feels)}${data.units}`],
                ["High / Low", data.tMax != null ? `${Math.round(data.tMax)}° / ${Math.round(data.tMin)}°` : "–"],
                ["Humidity", `${data.humidity}%`],
                ["Wind", `${Math.round(data.windSpeed)} km/h ${COMPASS[Math.round((data.windDir || 0) / 45) % 8]}`],
                ["Clouds", `${data.cloudCover}%`],
                ["Sun", `${hm(data.sunrise)} ↑  ${hm(data.sunset)} ↓`],
                ["Updated", ago === 0 ? "just now" : `${ago} min ago`],
            ];
            for (const [k, v] of rows) {
                const row = document.createElement("div");
                const a = document.createElement("span"); a.textContent = k;
                const b = document.createElement("b"); b.textContent = v;
                row.append(a, b);
                det.appendChild(row);
            }
        }
    }

    document.body.addEventListener("mouseenter", () => { if (data) $("details").classList.remove("hidden"); });
    document.body.addEventListener("mouseleave", () => $("details").classList.add("hidden"));
    $("msg").addEventListener("click", () => { if (errorMsg) vscode.postMessage({ type: "refresh" }); });
    $("place").addEventListener("click", () => vscode.postMessage({ type: "setLocation" }));
    canvas.addEventListener("dblclick", () => vscode.postMessage({ type: "refresh" }));

    // ---------- messages ----------
    window.addEventListener("message", (e) => {
        const m = e.data;
        if (!m || m.type !== "state") return;
        const prevPS = settings.pixelSize;
        settings = { ...settings, ...m.settings };
        loading = m.loading;
        errorMsg = m.error || null;
        const newData = m.data;
        const newSeed = newData ? `${newData.location.lat.toFixed(2)},${newData.location.lon.toFixed(2)}` : "";
        data = newData || data;

        const { type, t } = computeTarget();
        currentType = type;
        target = t;
        if (!initialized || !seedKey) {
            Object.assign(cur, target);
            if (target.snow > 0.05 || (data && tempC() < -2)) snowCover = Math.max(snowCover, 0.5);
        }
        if (prevPS !== settings.pixelSize) { W = 0; H = 0; resize(); }
        if (newSeed && newSeed !== seedKey) {
            seedKey = newSeed;
            if (W > 0) { genTerrain(); populateClouds(); }
        }
        terrainKey = "";
        updateOverlay();
        drawNow();
    });

    setInterval(updateOverlay, 30000);
    resize();
    vscode.postMessage({ type: "ready" });
    requestAnimationFrame(frame);
})();
