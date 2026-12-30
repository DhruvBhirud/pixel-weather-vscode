// Pixel Weather — extension host side.
// Fetches real weather (Open-Meteo, no API key) for an auto-detected or
// configured location and streams it to a pixel-art webview view. The view is
// a normal contributed webview view, so it can be dragged into any sidebar,
// the secondary sidebar or the bottom panel (next to Terminal).

const fs = require("fs");
const path = require("path");
const vscode = require("vscode");
const S = require("./media/shared.js");
const MASCOTS = require("./media/mascots.js");
const BATTLE = require("./media/battle.js");

const VIEW_ID = "pixelWeather.scene";
const UA = { "User-Agent": "pixel-weather-vscode" };
const IP_CACHE_MS = 3 * 60 * 60 * 1000; // re-detect the IP location at most every 3 h
const RETRY_MS = 2 * 60 * 1000; // retry this soon after a failed refresh

/** Small fetch wrapper with timeout and JSON parsing. */
async function getJson(url, timeoutMs = 10000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const res = await fetch(url, { headers: UA, signal: ctrl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
        return await res.json();
    } finally {
        clearTimeout(t);
    }
}

/**
 * Resolve the user's location from their public IP, trying several free
 * services. The result is city-level at best (and wrong behind a VPN), so it is
 * flagged `approx` and shown as such.
 */
async function detectLocation() {
    const providers = [
        async () => {
            const j = await getJson("https://ipapi.co/json/");
            if (j.error || j.latitude == null) throw new Error(j.reason || "ipapi.co failed");
            return { lat: j.latitude, lon: j.longitude, name: j.city, country: j.country_name };
        },
        async () => {
            const j = await getJson("https://ipwho.is/");
            if (j.success === false) throw new Error(j.message || "ipwho.is failed");
            return { lat: j.latitude, lon: j.longitude, name: j.city, country: j.country };
        },
        async () => {
            const j = await getJson("https://get.geojs.io/v1/ip/geo.json");
            return {
                lat: parseFloat(j.latitude),
                lon: parseFloat(j.longitude),
                name: j.city,
                country: j.country,
            };
        },
    ];
    let lastErr;
    for (const p of providers) {
        try {
            const loc = await p();
            if (Number.isFinite(loc.lat) && Number.isFinite(loc.lon)) return { ...loc, approx: true };
        } catch (e) {
            lastErr = e;
        }
    }
    throw new Error(`Could not detect location (${lastErr ? lastErr.message : "unknown"})`);
}

/** Resolve a typed location: "lat,lon" or a place name via Open-Meteo geocoding. */
async function geocode(query) {
    const coords = S.parseCoords(query);
    if (coords) {
        return { ...coords, name: `${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)}`, country: "" };
    }
    const { place, hint } = S.splitPlaceQuery(query);
    if (!place) throw new Error("Empty location");
    const url =
        "https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=" +
        encodeURIComponent(place);
    const j = await getJson(url);
    const pick = S.pickGeocodeResult(j.results, hint);
    if (!pick) throw new Error(`Location "${query}" not found`);
    return {
        lat: pick.latitude,
        lon: pick.longitude,
        name: pick.name,
        country: pick.country || "",
        population: pick.population || 0,
    };
}

const TERRAIN_MS = 180 * 24 * 60 * 60 * 1000; // land and climate barely change: re-measure twice a year
const TERRAIN_TIMEOUT = 8000;
const TERRAIN_RULES = 2; // bump when classifyBiome changes, so cached places are measured again

/**
 * Population of the named place: from the geocoder when the user typed a place,
 * else a name lookup that must land within 40 km of the coordinates (the IP
 * services give a city name). Typed coordinates have no name, so 0.
 */
async function placePopulation(loc) {
    if (Number.isFinite(loc.population)) return loc.population;
    if (!loc.name || S.parseCoords(loc.name)) return 0;
    const j = await getJson(
        "https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=" +
            encodeURIComponent(loc.name),
        TERRAIN_TIMEOUT
    );
    const km = (r) => Math.hypot(r.latitude - loc.lat, (r.longitude - loc.lon) * Math.cos((loc.lat * Math.PI) / 180)) * 111;
    const near = (j.results || []).filter((r) => km(r) <= 40).sort((a, b) => km(a) - km(b));
    return near.length ? near[0].population || 0 : 0;
}

/**
 * Measure the place for the "auto" biome (see classifyBiome in shared.js):
 * elevation samples around it, the last five years' climate and the population.
 * Each part fails quietly; with no elevation at all it returns null and the
 * webview falls back to the coarse offline guess.
 */
async function fetchTerrain(loc) {
    const pts = S.terrainPoints(loc.lat, loc.lon);
    // The five last full years: one year alone can be freakishly wet or dry.
    const year = new Date().getUTCFullYear() - 1;
    const elev = getJson(
        `https://api.open-meteo.com/v1/elevation?latitude=${pts.lats.join(",")}&longitude=${pts.lons.join(",")}`,
        TERRAIN_TIMEOUT
    );
    const climate = getJson(
        `https://archive-api.open-meteo.com/v1/archive?latitude=${loc.lat}&longitude=${loc.lon}` +
            `&start_date=${year - 4}-01-01&end_date=${year}-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=UTC`,
        TERRAIN_TIMEOUT
    );
    const [e, c, p] = await Promise.allSettled([elev, climate, placePopulation(loc)]);
    if (e.status !== "fulfilled" || !Array.isArray(e.value.elevation)) return null;
    const facts = S.terrainFacts(e.value.elevation, pts);
    facts.climate = c.status === "fulfilled" ? S.climateFromDaily(c.value.daily, loc.lat) : null;
    facts.population = p.status === "fulfilled" ? p.value : 0;
    const { biome, why, tropical } = S.classifyBiome(facts);
    // A partial measurement is used but not cached, so the next refresh completes it.
    return { biome, why, tropical, complete: !!facts.climate && p.status === "fulfilled" };
}

async function fetchWeather(loc, units) {
    const params = new URLSearchParams({
        latitude: String(loc.lat),
        longitude: String(loc.lon),
        current: [
            "temperature_2m", "apparent_temperature", "relative_humidity_2m", "is_day",
            "precipitation", "rain", "showers", "snowfall", "weather_code", "cloud_cover",
            "wind_speed_10m", "wind_direction_10m", "visibility", "uv_index", "pressure_msl",
        ].join(","),
        hourly: "temperature_2m,weather_code,precipitation_probability,precipitation,is_day,cloud_cover,wind_speed_10m",
        daily: "weather_code,sunrise,sunset,temperature_2m_max,temperature_2m_min,uv_index_max",
        timezone: "auto",
        forecast_days: "4",
        past_hours: "3",
        forecast_hours: "25",
        wind_speed_unit: "kmh",
        temperature_unit: units === "fahrenheit" ? "fahrenheit" : "celsius",
    });
    const j = await getJson(`https://api.open-meteo.com/v1/forecast?${params}`);
    const c = j.current;
    const d = j.daily || {};
    const first = (arr) => (arr && arr.length ? arr[0] : null);
    return {
        location: loc,
        units: units === "fahrenheit" ? "°F" : "°C",
        temp: c.temperature_2m,
        feels: c.apparent_temperature,
        humidity: c.relative_humidity_2m,
        isDay: c.is_day === 1,
        precipitation: c.precipitation,
        rain: (c.rain || 0) + (c.showers || 0),
        snowfall: c.snowfall || 0,
        code: c.weather_code,
        description: S.describeCode(c.weather_code),
        cloudCover: c.cloud_cover,
        windSpeed: c.wind_speed_10m,
        windDir: c.wind_direction_10m,
        visibility: c.visibility,
        pressure: c.pressure_msl,
        uv: c.uv_index,
        uvMax: first(d.uv_index_max),
        utcOffset: j.utc_offset_seconds || 0,
        localTime: c.time, // ISO, local to the location
        sunrise: first(d.sunrise),
        sunset: first(d.sunset),
        tMax: first(d.temperature_2m_max),
        tMin: first(d.temperature_2m_min),
        recentRain: S.rainedRecently(j.hourly, c.time),
        hours: S.nextHours(j.hourly, c.time, 24),
        days: S.nextDays(d, 3),
        fetchedAt: Date.now(),
    };
}

/**
 * Optional extras; each fails quietly so the scene never breaks because of them.
 * They get a shorter timeout so a slow service (NOAA can take 10 s+) does not
 * hold up the weather itself.
 */
async function fetchExtras(loc) {
    const EXTRA_TIMEOUT = 6000;
    const aq = getJson(
        "https://air-quality-api.open-meteo.com/v1/air-quality?current=us_aqi,pm2_5" +
            `&latitude=${loc.lat}&longitude=${loc.lon}`,
        EXTRA_TIMEOUT
    ).then((j) => j.current || {});
    // Space weather only matters where auroras can happen.
    const kp =
        Math.abs(loc.lat) >= 45
            ? getJson("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json", EXTRA_TIMEOUT).then(
                  S.parseKp
              )
            : Promise.resolve(null);
    const [aqR, kpR] = await Promise.allSettled([aq, kp]);
    const air = aqR.status === "fulfilled" ? aqR.value : {};
    const kpVal = kpR.status === "fulfilled" ? kpR.value : null;
    return {
        aqi: Number.isFinite(air.us_aqi) ? air.us_aqi : null,
        pm25: Number.isFinite(air.pm2_5) ? air.pm2_5 : null,
        kp: kpVal,
        aurora: S.auroraStrength(loc.lat, kpVal),
    };
}

function iconFor(code, isDay) {
    if (code >= 95) return "⛈️";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "❄️";
    if (code >= 51) return "🌧️";
    if (code === 45 || code === 48) return "🌫️";
    if (code === 3) return "☁️";
    if (code === 2) return isDay ? "⛅" : "☁️";
    return isDay ? "☀️" : "🌙";
}

const PREVIEW_TYPES = [
    "auto", "clear", "partly-cloudy", "overcast", "fog", "drizzle", "rain", "heavy-rain",
    "snow", "heavy-snow", "thunderstorm", "hail", "rainbow", "aurora", "aurora-storm",
];

const MAX_COMPANIONS = 6;

const CATALOGUE_MS = 30 * 24 * 60 * 60 * 1000; // re-fetch the character list monthly

/**
 * Look up a companion by name or number in the sprite catalogue. Returns { id, name, types,
 * stats }: types and base stats drive fight mode (battle.js). Throws when not found.
 */
async function lookupCompanion(input) {
    const key = S.normalizeCompanionName(input);
    if (!key) throw new Error(`"${input}" is not a valid companion name or number`);
    try {
        const j = await getJson(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(key)}`, 15000);
        const types = (j.types || []).slice().sort((a, b) => a.slot - b.slot).map((t) => t.type.name);
        const stat = (n) => ((j.stats || []).find((x) => x.stat.name === n) || {}).base_stat || 60;
        const stats = {
            hp: stat("hp"),
            atk: Math.max(stat("attack"), stat("special-attack")),
            def: Math.round((stat("defense") + stat("special-defense")) / 2),
            spd: stat("speed"),
        };
        return { id: j.id, name: j.name, types, stats };
    } catch (e) {
        if (/HTTP 404/.test(e.message)) throw new Error(`No companion called "${input}"`);
        throw e;
    }
}

/** Every character in the catalogue as { id, name }, for the Add a Companion list. */
async function fetchCatalogue() {
    const j = await getJson("https://pokeapi.co/api/v2/pokemon?limit=1025", 20000);
    return (j.results || [])
        .map((r) => ({ name: r.name, id: Number((r.url.match(/\/(\d+)\/?$/) || [])[1]) }))
        .filter((r) => r.id);
}

class WeatherProvider {
    constructor(context) {
        this.context = context;
        this.view = undefined;
        this.data = context.globalState.get("pixelWeather.lastData");
        this.error = undefined;
        this.offline = false;
        this.loading = false;
        this.timer = undefined;
        this.retryTimer = undefined;
        this.preview = undefined; // temporary preview weather, not persisted
        this.previewTime = undefined; // temporary preview time of day, not persisted
        this.previewBiome = undefined; // temporary preview biome, not persisted
        this.companionList = []; // resolved companions: [{ id, name, localUri? }]
        this.lastAlerts = {}; // id -> timestamp (cooldown for opt-in alerts)
        this.status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
        this.status.command = "pixelWeather.focus";
        context.subscriptions.push(this.status);
    }

    cfg() {
        return vscode.workspace.getConfiguration("pixelWeather");
    }

    getResourceRoots() {
        const roots = [vscode.Uri.joinPath(this.context.extensionUri, "media")];
        const localFolder = (this.cfg().get("companions.localFolder") || "").trim();
        if (localFolder && fs.existsSync(localFolder)) {
            roots.push(vscode.Uri.file(localFolder));
        }
        return roots;
    }

    resolveWebviewView(view) {
        // Called again every time the view is moved to another container,
        // so all state lives here and is re-sent when the webview says "ready".
        this.view = view;
        view.webview.options = { enableScripts: true, localResourceRoots: this.getResourceRoots() };
        view.webview.html = this.html(view.webview);
        view.webview.onDidReceiveMessage((msg) => {
            if (msg.type === "ready") this.post();
            else if (msg.type === "refresh") this.refresh(true);
            else if (msg.type === "setLocation") vscode.commands.executeCommand("pixelWeather.switchLocation");
            else if (msg.type === "savedPng") this.savePngDataUrl(msg.dataUrl);
            else if (msg.type === "fightLanguage") vscode.commands.executeCommand("pixelWeather.fightLanguage");
        });
        view.onDidChangeVisibility(() => {
            if (view.visible) {
                this.post();
                if (this.isStale()) this.refresh();
            }
        });
        view.onDidDispose(() => {
            if (this.view === view) this.view = undefined;
        });
    }

    updateWebviewRoots() {
        if (!this.view) return;
        this.view.webview.options = { enableScripts: true, localResourceRoots: this.getResourceRoots() };
        this.view.webview.html = this.html(this.view.webview);
    }

    async savePngDataUrl(dataUrl) {
        if (!dataUrl || !String(dataUrl).startsWith("data:image/png;base64,")) {
            vscode.window.showErrorMessage("Pixel Weather: could not capture snapshot.");
            return;
        }
        const city = ((this.data && this.data.location && this.data.location.name) || "weather")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        const defaultName = `pixel-weather-${city || "scene"}.png`;
        const uri = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(path.join(require("os").homedir(), defaultName)),
            filters: { PNG: ["png"] },
            title: "Save Pixel Weather Snapshot",
        });
        if (!uri) return;
        const b64 = dataUrl.slice("data:image/png;base64,".length);
        await vscode.workspace.fs.writeFile(uri, Buffer.from(b64, "base64"));
        vscode.window.showInformationMessage(`Pixel Weather: saved ${path.basename(uri.fsPath)}`);
    }

    isStale() {
        if (!this.data) return true;
        const mins = this.cfg().get("refreshMinutes", 15);
        return Date.now() - this.data.fetchedAt > mins * 60 * 1000;
    }

    schedule() {
        clearInterval(this.timer);
        const mins = Math.max(5, this.cfg().get("refreshMinutes", 15));
        this.timer = setInterval(() => this.refresh(), mins * 60 * 1000);
    }

    /** IP location, cached for a few hours so every refresh does not hit the IP services. */
    async autoLocation(force) {
        const cached = this.context.globalState.get("pixelWeather.ipLoc");
        if (!force && cached && Date.now() - cached.at < IP_CACHE_MS) return cached.loc;
        const loc = await detectLocation();
        await this.context.globalState.update("pixelWeather.ipLoc", { loc, at: Date.now() });
        return loc;
    }

    /** The measured biome for a location, cached per ~1 km so it is fetched rarely. */
    async terrainFor(loc) {
        const key = `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
        const cache = this.context.globalState.get("pixelWeather.terrain") || {};
        const hit = cache[key] && cache[key].rules === TERRAIN_RULES ? cache[key] : null;
        const pick = (t) => ({ biome: t.biome, why: t.why, tropical: !!t.tropical });
        if (hit && Date.now() - hit.at < TERRAIN_MS) return pick(hit);
        let t = null;
        try {
            t = await fetchTerrain(loc);
        } catch (e) {
            t = null;
        }
        if (!t) return hit ? pick(hit) : null; // stale beats nothing
        if (t.complete) {
            const keep = Object.entries(cache).sort((a, b) => b[1].at - a[1].at).slice(0, 19);
            await this.context.globalState.update("pixelWeather.terrain", {
                ...Object.fromEntries(keep),
                [key]: { ...pick(t), at: Date.now(), rules: TERRAIN_RULES },
            });
        }
        return pick(t);
    }

    async refresh(userInitiated = false, { redetect = false } = {}) {
        if (this.loading) return;
        this.loading = true;
        this.error = undefined;
        clearTimeout(this.retryTimer);
        this.post();
        try {
            const cfg = this.cfg();
            const query = (cfg.get("location") || "").trim();
            let loc;
            if (query) {
                const cached = this.context.globalState.get("pixelWeather.geo");
                loc = cached && cached.query === query ? cached.loc : await geocode(query);
                await this.context.globalState.update("pixelWeather.geo", { query, loc });
            } else {
                loc = await this.autoLocation(redetect);
            }
            const [weather, extras, terrain] = await Promise.all([
                fetchWeather(loc, cfg.get("units", "celsius")),
                fetchExtras(loc),
                this.terrainFor(loc),
            ]);
            this.data = { ...weather, ...extras, terrain };
            this.offline = false;
            await this.context.globalState.update("pixelWeather.lastData", this.data);
            this.maybeNotifyAlerts();
        } catch (e) {
            const msg = e && e.message ? e.message : String(e);
            if (this.data) {
                // Offline mode: keep showing the last weather, marked with its age.
                this.offline = true;
            } else {
                this.error = msg;
            }
            if (userInitiated) vscode.window.showWarningMessage(`Pixel Weather: ${msg}`);
            this.retryTimer = setTimeout(() => this.refresh(), RETRY_MS);
        } finally {
            this.loading = false;
            this.post();
        }
    }

    maybeNotifyAlerts() {
        if (!this.cfg().get("alerts.enabled", false) || !this.data) return;
        const alerts = S.alertsFor(this.data);
        const now = Date.now();
        const COOLDOWN = 2 * 60 * 60 * 1000;
        for (const a of alerts) {
            if (this.lastAlerts[a.id] && now - this.lastAlerts[a.id] < COOLDOWN) continue;
            this.lastAlerts[a.id] = now;
            vscode.window.showInformationMessage(`Pixel Weather ${a.icon} ${a.text}`);
        }
    }

    /**
     * Resolve the configured companions (local folder sprites or catalogue names/ids).
     * Lookups are cached in globalState so this only goes to the network for new names.
     */
    async resolveCompanions() {
        const cfg = this.cfg();
        if (!cfg.get("companions.enabled", false)) {
            this.companionList = [];
            return;
        }
        const localFolder = (cfg.get("companions.localFolder") || "").trim();
        if (localFolder && fs.existsSync(localFolder)) {
            try {
                const files = fs.readdirSync(localFolder).filter(S.isSpriteFile).slice(0, MAX_COMPANIONS);
                if (files.length) {
                    this.companionList = files.map((file, i) => ({
                        id: `local-${i}-${file}`,
                        name: path.basename(file, path.extname(file)),
                        localPath: path.join(localFolder, file),
                    }));
                    return;
                }
            } catch (e) {
                vscode.window.showWarningMessage(`Pixel Weather: could not read local sprite folder (${e.message})`);
            }
        }
        const names = (cfg.get("companions.names", []) || []).slice(0, MAX_COMPANIONS);
        const cache = { ...(this.context.globalState.get("pixelWeather.companionIds") || {}) };
        const out = [];
        const failed = [];
        for (const raw of names) {
            // Built-in AI mascots are drawn in the webview: no lookup, works offline.
            const mascot = MASCOTS.resolve(raw);
            if (mascot) {
                out.push({ id: `${MASCOTS.groupOf(mascot)}-${mascot}`, name: MASCOTS.MASCOTS[mascot].label, mascot });
                continue;
            }
            const key = S.normalizeCompanionName(raw);
            if (!key) { failed.push(raw); continue; }
            // Entries cached before fight mode lack types and stats: fetch them again,
            // but keep the old entry if the network is down.
            if (!cache[key] || !cache[key].types) {
                try {
                    cache[key] = await lookupCompanion(key);
                } catch (e) {
                    if (!cache[key]) {
                        failed.push(raw);
                        continue;
                    }
                }
            }
            out.push(cache[key]);
        }
        await this.context.globalState.update("pixelWeather.companionIds", cache);
        this.companionList = out;
        if (failed.length) {
            vscode.window.showWarningMessage(`Pixel Weather: could not find ${failed.map((f) => `"${f}"`).join(", ")}`);
        }
    }

    companions() {
        const cfg = this.cfg();
        const webview = this.view ? this.view.webview : null;
        const list = this.companionList.map((p) => {
            if (p.localPath && webview) {
                return { id: p.id, name: p.name, localSrc: webview.asWebviewUri(vscode.Uri.file(p.localPath)).toString() };
            }
            return p;
        });
        return {
            enabled: cfg.get("companions.enabled", false),
            list,
            altColors: cfg.get("companions.altColors", false),
            size: cfg.get("companions.size", 1),
            fight: cfg.get("companions.fight", false),
            respawnSeconds: cfg.get("companions.respawnSeconds", 15),
            fightLanguage: cfg.get("companions.fightLanguage", "english"),
        };
    }

    settings() {
        const cfg = this.cfg();
        return {
            pixelSize: cfg.get("pixelSize", 3),
            showInfo: cfg.get("showInfo", true),
            forceWeather: this.preview || cfg.get("forceWeather", "auto"),
            forceTime: this.previewTime || cfg.get("forceTime", "auto"),
            sky: cfg.get("sky", "realistic"),
            biome: this.previewBiome || cfg.get("biome", "auto"),
            prop: cfg.get("prop", "auto"),
            windUnits: cfg.get("windUnits", "auto"),
            motion: cfg.get("motion", "auto"),
            season: cfg.get("season", "auto"),
            soundEnabled: cfg.get("sound.enabled", false),
            soundVolume: cfg.get("sound.volume", 0.35),
            clock: cfg.get("clock.enabled", false),
            clockFormat: cfg.get("clock.format", "24h"),
            party: cfg.get("party.enabled", false),
        };
    }

    post() {
        this.updateStatus();
        if (!this.view) return;
        const d = this.data;
        this.view.webview.postMessage({
            type: "state",
            data: d || null,
            error: this.error,
            offline: this.offline,
            loading: this.loading,
            settings: this.settings(),
            companions: this.companions(),
        });
        if (d) {
            const approx = d.location.approx ? " (approx.)" : "";
            this.view.description = `${Math.round(d.temp)}${d.units} · ${d.location.name || ""}${approx}`;
        }
    }

    updateStatus() {
        const d = this.data;
        if (!this.cfg().get("statusBar", true) || !d) {
            this.status.hide();
            return;
        }
        const desc = S.describeCode(d.code);
        const alerts = this.cfg().get("alerts.enabled", false) ? S.alertsFor(d) : [];
        const alertBadge = alerts.length ? ` ${alerts[0].icon}` : "";
        this.status.text = `${iconFor(d.code, d.isDay)} ${Math.round(d.temp)}${d.units}${alertBadge}${this.offline ? " 📴" : ""}`;
        const place =
            `**${d.location.name || "Unknown"}**${d.location.country ? ", " + d.location.country : ""}` +
            (d.location.approx ? " _(approximate, from your IP address)_" : "");
        const wind = S.formatWind(d.windSpeed, this.cfg().get("windUnits", "auto"), d.units);
        const lines = [
            place,
            `${desc} · ${Math.round(d.temp)}${d.units} (feels ${Math.round(d.feels)}${d.units})`,
            `Humidity ${d.humidity}% · Wind ${wind} · Clouds ${d.cloudCover}%`,
        ];
        if (alerts.length) lines.push(alerts.map((a) => `${a.icon} ${a.text}`).join(" · "));
        if (this.offline) lines.push(`📴 Offline: showing weather that is ${S.formatAge(Date.now() - d.fetchedAt)}`);
        this.status.tooltip = new vscode.MarkdownString(lines.join("\n\n"));
        this.status.show();
    }

    html(webview) {
        const media = vscode.Uri.joinPath(this.context.extensionUri, "media");
        const src = (f) => webview.asWebviewUri(vscode.Uri.joinPath(media, f));
        const nonce = [...Array(32)].map(() => Math.random().toString(36)[2]).join("");
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: https://raw.githubusercontent.com; style-src ${webview.cspSource}; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${src("scene.css")}">
<title>Pixel Weather</title>
</head>
<body>
<canvas id="scene"></canvas>
<div id="companions" class="companions"></div>
<div id="info" class="info hidden">
  <div class="row1"><span id="temp"></span><span id="desc"></span></div>
  <div class="row2" id="place" title="Click to set a location"></div>
</div>
<div id="details" class="details hidden"></div>
<div id="msg" class="msg hidden"></div>
<script nonce="${nonce}" src="${src("shared.js")}"></script>
<script nonce="${nonce}" src="${src("astro.js")}"></script>
<script nonce="${nonce}" src="${src("audio.js")}"></script>
<script nonce="${nonce}" src="${src("scene.js")}"></script>
<script nonce="${nonce}" src="${src("mascots/ai.js")}"></script>
<script nonce="${nonce}" src="${src("mascots/anime/demonslayer.js")}"></script>
<script nonce="${nonce}" src="${src("mascots/anime/onepiece.js")}"></script>
<script nonce="${nonce}" src="${src("mascots/memes.js")}"></script>
<script nonce="${nonce}" src="${src("mascots.js")}"></script>
<script nonce="${nonce}" src="${src("accessories.js")}"></script>
<script nonce="${nonce}" src="${src("battle.js")}"></script>
<script nonce="${nonce}" src="${src("companions.js")}"></script>
</body>
</html>`;
    }
}

async function moveTo(destinationId, label) {
    // `vscode.moveViews` is the built-in command the workbench uses to relocate
    // views (it also opens the destination); fall back to the picker if it fails.
    try {
        await vscode.commands.executeCommand("vscode.moveViews", {
            viewIds: [VIEW_ID],
            destinationId,
        });
    } catch {
        await pickMove(`Choose ${label}`);
    }
}

async function pickMove(hint) {
    if (hint) vscode.window.setStatusBarMessage(`Pixel Weather: ${hint}`, 6000);
    // Pass the view id explicitly: focusing the view first does not work, because
    // focus lands inside the webview and the workbench then reports that no view
    // is focused.
    await vscode.commands.executeCommand("workbench.action.moveFocusedView", VIEW_ID);
}

function activate(context) {
    const provider = new WeatherProvider(context);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(VIEW_ID, provider, {
            webviewOptions: { retainContextWhenHidden: false },
        })
    );

    const reg = (id, fn) => context.subscriptions.push(vscode.commands.registerCommand(id, fn));

    reg("pixelWeather.refresh", () => provider.refresh(true));
    reg("pixelWeather.focus", () => vscode.commands.executeCommand(`${VIEW_ID}.focus`));

    reg("pixelWeather.setLocation", async () => {
        const current = provider.cfg().get("location") || "";
        const value = await vscode.window.showInputBox({
            title: "Pixel Weather location",
            prompt: 'City ("Pune", "Paris, France") or "lat,lon". Leave empty to auto-detect.',
            value: current,
            ignoreFocusOut: true,
        });
        if (value === undefined) return;
        if (value.trim()) {
            // Validate before saving so a typo doesn't leave a broken setting.
            try {
                const loc = await geocode(value);
                await context.globalState.update("pixelWeather.geo", { query: value.trim(), loc });
            } catch (e) {
                vscode.window.showErrorMessage(`Pixel Weather: ${e.message}`);
                return;
            }
        }
        await provider.cfg().update("location", value.trim(), vscode.ConfigurationTarget.Global);
        // The config listener triggers the refresh.
    });

    reg("pixelWeather.useCurrentLocation", async () => {
        const current = (provider.cfg().get("location") || "").trim();
        if (current) {
            await provider.cfg().update("location", "", vscode.ConfigurationTarget.Global);
        }
        // Always re-detect: the network (or VPN) may have changed since the cached lookup.
        await context.globalState.update("pixelWeather.ipLoc", undefined);
        if (!current) provider.refresh(true, { redetect: true });
    });

    reg("pixelWeather.previewWeather", async () => {
        const pick = await vscode.window.showQuickPick(
            PREVIEW_TYPES.map((t) => ({
                label: t === "auto" ? "$(globe) Real weather" : t,
                value: t,
                description: t === "auto" ? "back to live data" : "temporary preview",
            })),
            { title: "Preview weather (temporary, resets on reload)" }
        );
        if (!pick) return;
        provider.preview = pick.value === "auto" ? undefined : pick.value;
        provider.post();
    });

    const companionNames = () => [...(provider.cfg().get("companions.names", []) || [])];
    const saveCompanions = async (list, enable) => {
        const cfg = provider.cfg();
        await cfg.update("companions.names", list, vscode.ConfigurationTarget.Global);
        if (enable && !cfg.get("companions.enabled", false)) {
            await cfg.update("companions.enabled", true, vscode.ConfigurationTarget.Global);
        }
        // The config listener resolves the companions and updates the view.
    };

    const capName = (n) => n.replace(/(^|-)([a-z])/g, (_, d, c) => (d ? " " : "") + c.toUpperCase());

    /** The character list, cached for a month so the menu also works offline. */
    const catalogue = async () => {
        const cached = context.globalState.get("pixelWeather.companionCatalogue");
        if (cached && cached.list && cached.list.length && Date.now() - cached.at < CATALOGUE_MS) return cached.list;
        try {
            const list = await fetchCatalogue();
            await context.globalState.update("pixelWeather.companionCatalogue", { at: Date.now(), list });
            return list;
        } catch (e) {
            if (cached && cached.list) return cached.list; // stale beats nothing
            throw e;
        }
    };

    const addCharacter = async (list, value) => {
        try {
            const mon = await vscode.window.withProgress(
                { location: vscode.ProgressLocation.Notification, title: `Looking up ${value.trim()}…` },
                () => lookupCompanion(value)
            );
            const cache = { ...(context.globalState.get("pixelWeather.companionIds") || {}) };
            cache[mon.name] = mon;
            await context.globalState.update("pixelWeather.companionIds", cache);
            await saveCompanions([...list, mon.name], true);
        } catch (e) {
            vscode.window.showErrorMessage(`Pixel Weather: ${e.message}`);
        }
    };

    // Add a companion: first the category (Anime has a series step under it), then a name.
    reg("pixelWeather.addCompanion", async () => {
        const list = companionNames();
        if (list.length >= MAX_COMPANIONS) {
            vscode.window.showWarningMessage(`Pixel Weather: you already have ${MAX_COMPANIONS} companions. Remove one first.`);
            return;
        }
        // Top-level packs (AI agents, Memes) come from media/mascots/; Anime groups the
        // series packs under media/mascots/anime/ plus Pokémon.
        const category = await vscode.window.showQuickPick(
            [
                ...MASCOTS.packs()
                    .filter((p) => p.category !== "anime")
                    .map((p) => ({
                        label: `$(${p.icon}) ${p.label}`,
                        description: `${p.count} built in`,
                        detail: p.detail,
                        value: p.group,
                    })),
                {
                    label: "$(star-full) Anime",
                    description: "by series",
                    detail: `${[...MASCOTS.packs("anime").map((p) => p.label), "Pokémon"].join(", ")}.`,
                    value: "anime",
                },
            ],
            { title: "Add a companion", placeHolder: "Choose a category" }
        );
        if (!category) return;

        if (category.value !== "anime") {
            const pack = MASCOTS.packs().find((p) => p.group === category.value);
            const meme = category.value === "meme";
            const pick = await vscode.window.showQuickPick(
                MASCOTS.list(category.value).map((m) => {
                    const agent = BATTLE.AGENTS[m.key];
                    return {
                        label: m.label,
                        description: agent ? `fights with ${meme ? "its" : "a"} ${agent.label}` : "",
                        value: m.key,
                    };
                }),
                {
                    title: `Add a companion › ${pack.label}`,
                    placeHolder: meme ? "Pick a meme" : "Pick an AI agent",
                }
            );
            if (pick) await saveCompanions([...list, pick.value], true);
            return;
        }

        // Anime: pick the series first.
        const series = await vscode.window.showQuickPick(
            [
                ...MASCOTS.packs("anime").map((p) => ({
                    label: p.label,
                    description: `${p.count} built-in characters`,
                    detail: p.detail,
                    value: p.group,
                })),
                {
                    label: "Pokémon",
                    description: "1,025 characters",
                    detail: "Pick from the full list, or search by name or number. Sprites load from GitHub.",
                    value: "pokemon",
                },
            ],
            { title: "Add a companion › Anime", placeHolder: "Choose a series" }
        );
        if (!series) return;

        if (series.value !== "pokemon") {
            const label = series.label;
            const pick = await vscode.window.showQuickPick(
                MASCOTS.list(series.value).map((m) => ({ label: m.label, value: m.key })),
                {
                    title: `Add a companion › Anime › ${label}`,
                    placeHolder: "Pick a character",
                }
            );
            if (pick) await saveCompanions([...list, pick.value], true);
            return;
        }

        const TYPE = "__type__";
        let items;
        try {
            const all = await vscode.window.withProgress(
                { location: vscode.ProgressLocation.Window, title: "Loading characters…" },
                () => catalogue()
            );
            items = all.map((c) => ({ label: capName(c.name), description: `#${c.id}`, value: c.name }));
        } catch (e) {
            items = []; // offline and never loaded: typing a name still works
        }
        const pick = await vscode.window.showQuickPick(
            [
                { label: "$(edit) Type a name or number…", value: TYPE, alwaysShow: true },
                ...items,
            ],
            {
                title: "Add a companion › Anime › Pokémon",
                placeHolder: items.length ? "Search by name or number" : "Offline: type a name or number",
                matchOnDescription: true,
            }
        );
        if (!pick) return;
        let value = pick.value;
        if (value === TYPE) {
            value = await vscode.window.showInputBox({
                title: "Add a Pokémon",
                prompt: 'Name or number, e.g. "25" or "133"',
                ignoreFocusOut: true,
            });
            if (!value || !value.trim()) return;
            if (MASCOTS.resolve(value)) {
                await saveCompanions([...list, MASCOTS.resolve(value)], true);
                return;
            }
        }
        await addCharacter(list, value);
    });

    reg("pixelWeather.toggleFight", async () => {
        const cfg = provider.cfg();
        const on = !cfg.get("companions.fight", false);
        await cfg.update("companions.fight", on, vscode.ConfigurationTarget.Global);
        if (on && companionNames().length < 2) {
            vscode.window.showInformationMessage("Pixel Weather: fight mode is on. Add at least two companions to see a battle.");
        }
    });

    reg("pixelWeather.fightLanguage", async () => {
        const cfg = provider.cfg();
        const current = cfg.get("companions.fightLanguage", "english");
        const items = [
            { label: "English", value: "english", description: "ROUND 1 · FIGHT! · K.O.!" },
            { label: "हिन्दी  Hindi", value: "hindi", description: "राउंड १ · फाइट! · के.ओ.!" },
            { label: "मराठी  Marathi", value: "marathi", description: "राऊंड १ · फाईट! · के.ओ.!" },
            { label: "संस्कृत  Sanskrit", value: "sanskrit", description: "राउण्ड् १ · फाइट्! · के.ओ.!" },
        ].map((it) => ({ ...it, label: `${it.value === current ? "$(check) " : "$(blank) "}${it.label}` }));
        const pick = await vscode.window.showQuickPick(items, { title: "Fight HUD language", placeHolder: "Banners, countdown and damage words" });
        if (!pick || pick.value === current) return;
        await cfg.update("companions.fightLanguage", pick.value, vscode.ConfigurationTarget.Global);
        if (!cfg.get("companions.fight", false)) {
            vscode.window.showInformationMessage("Pixel Weather: fight language saved. Turn on fight mode to see it.");
        }
    });

    reg("pixelWeather.removeCompanion", async () => {
        const list = companionNames();
        if (!list.length) {
            vscode.window.showInformationMessage("Pixel Weather: no companions yet.");
            return;
        }
        const pick = await vscode.window.showQuickPick(
            list.map((name, i) => {
                const key = MASCOTS.resolve(name);
                if (key) {
                    return { label: MASCOTS.MASCOTS[key].label, description: MASCOTS.describe(key), index: i };
                }
                return { label: capName(String(name)), description: "Anime › Pokémon", index: i };
            }),
            { title: "Remove a companion" }
        );
        if (!pick) return;
        list.splice(pick.index, 1);
        await saveCompanions(list, false);
    });

    reg("pixelWeather.toggleCompanions", async () => {
        const cfg = provider.cfg();
        await cfg.update("companions.enabled", !cfg.get("companions.enabled", false), vscode.ConfigurationTarget.Global);
    });

    reg("pixelWeather.toggleClock", async () => {
        const cfg = provider.cfg();
        const next = !cfg.get("clock.enabled", false);
        await cfg.update("clock.enabled", next, vscode.ConfigurationTarget.Global);
        vscode.window.setStatusBarMessage(`Pixel Weather clock dial ${next ? "on" : "off"}`, 2500);
    });

    reg("pixelWeather.toggleParty", async () => {
        const cfg = provider.cfg();
        const next = !cfg.get("party.enabled", false);
        await cfg.update("party.enabled", next, vscode.ConfigurationTarget.Global);
        vscode.window.setStatusBarMessage(next ? "Pixel Weather: party mode on" : "Pixel Weather: party's over", 2500);
    });

    reg("pixelWeather.toggleSound", async () => {
        const cfg = provider.cfg();
        const next = !cfg.get("sound.enabled", false);
        await cfg.update("sound.enabled", next, vscode.ConfigurationTarget.Global);
        vscode.window.setStatusBarMessage(`Pixel Weather sound ${next ? "on" : "off"}`, 2500);
    });

    reg("pixelWeather.previewTime", async () => {
        const items = [
            { label: "$(clock) Live local time", value: "auto", description: "back to real time" },
            { label: "Dawn", value: "dawn", description: "sunrise glow" },
            { label: "Day", value: "day", description: "mid-morning sun" },
            { label: "Dusk", value: "dusk", description: "sunset glow" },
            { label: "Night", value: "night", description: "stars & moon" },
        ];
        const pick = await vscode.window.showQuickPick(items, { title: "Preview time of day (temporary)" });
        if (!pick) return;
        provider.previewTime = pick.value === "auto" ? undefined : pick.value;
        provider.post();
    });

    reg("pixelWeather.previewBiome", async () => {
        const items = [
            {
                label: "$(globe) Auto (location biome)",
                value: "auto",
                description: provider.data && provider.data.terrain
                    ? `${provider.data.terrain.biome}: ${provider.data.terrain.why}`
                    : "back to setting / location default",
            },
            { label: "meadow", value: "meadow", description: "hills, flowers & mixed trees" },
            { label: "alpine", value: "alpine", description: "steep snowy peaks & pine forest" },
            { label: "desert", value: "desert", description: "warm dunes & cacti" },
            { label: "coastal", value: "coastal", description: "ocean waves & sun/moon reflections" },
            { label: "city", value: "city", description: "skyline with glowing night windows" },
            { label: "rainforest", value: "rainforest", description: "dense jungle canopy, palms & tropical flowers" },
            { label: "savanna", value: "savanna", description: "golden grass, acacias & flat-topped hills" },
            { label: "steppe", value: "steppe", description: "open dry grassland, shrubs & rocks" },
            { label: "mediterranean", value: "mediterranean", description: "cypress & olive trees on sun-dried hills" },
            { label: "taiga", value: "taiga", description: "endless dark pine forest" },
            { label: "tundra", value: "tundra", description: "treeless moss plain under icy mountains" },
        ];
        const pick = await vscode.window.showQuickPick(items, { title: "Preview biome (temporary, resets on reload)" });
        if (!pick) return;
        provider.previewBiome = pick.value === "auto" ? undefined : pick.value;
        provider.post();
    });

    reg("pixelWeather.saveCurrentLocation", async () => {
        const query = (provider.cfg().get("location") || "").trim();
        const locName = (provider.data && provider.data.location && provider.data.location.name) || query;
        if (!query && !locName) {
            vscode.window.showWarningMessage("Pixel Weather: no location to save yet.");
            return;
        }
        const saveQuery = query || `${provider.data.location.lat.toFixed(3)},${provider.data.location.lon.toFixed(3)}`;
        const label = await vscode.window.showInputBox({
            title: "Save current location",
            prompt: "Label for this favorite location",
            value: locName,
            ignoreFocusOut: true,
        });
        if (!label) return;
        const list = [...(provider.cfg().get("savedLocations", []) || [])];
        if (!list.some((item) => item.query === saveQuery)) {
            list.push({ label: label.trim(), query: saveQuery });
            await provider.cfg().update("savedLocations", list, vscode.ConfigurationTarget.Global);
            vscode.window.showInformationMessage(`Pixel Weather: saved "${label.trim()}".`);
        }
    });

    reg("pixelWeather.switchLocation", async () => {
        const saved = provider.cfg().get("savedLocations", []) || [];
        const items = [
            { label: "$(location) Enter a location…", action: "custom" },
            { label: "$(globe) Auto-detect current location", action: "auto" },
            ...saved.map((loc, idx) => ({
                label: `$(bookmark) ${loc.label || loc.query}`,
                description: loc.label ? loc.query : "",
                action: "saved",
                query: loc.query,
                idx,
            })),
        ];
        if (provider.data && provider.data.location) {
            items.push({ label: "$(add) Save current location…", action: "save" });
        }
        const pick = await vscode.window.showQuickPick(items, { title: "Pixel Weather locations" });
        if (!pick) return;
        if (pick.action === "custom") vscode.commands.executeCommand("pixelWeather.setLocation");
        else if (pick.action === "auto") vscode.commands.executeCommand("pixelWeather.useCurrentLocation");
        else if (pick.action === "save") vscode.commands.executeCommand("pixelWeather.saveCurrentLocation");
        else if (pick.action === "saved") {
            await provider.cfg().update("location", pick.query, vscode.ConfigurationTarget.Global);
        }
    });

    reg("pixelWeather.exportPng", () => {
        if (!provider.view) {
            vscode.window.showWarningMessage("Pixel Weather: open the Scene view first.");
            return;
        }
        provider.view.webview.postMessage({ type: "exportPng" });
    });

    reg("pixelWeather.moveView", () => pickMove());
    reg("pixelWeather.moveToPanel", () =>
        pickMove('pick "New Panel Entry" or an existing panel such as Terminal')
    );
    reg("pixelWeather.moveToExplorer", () => moveTo("workbench.view.explorer", "Explorer"));
    reg("pixelWeather.moveToSourceControl", () => moveTo("workbench.view.scm", "Source Control"));

    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((e) => {
            if (!e.affectsConfiguration("pixelWeather")) return;
            if (
                e.affectsConfiguration("pixelWeather.location") ||
                e.affectsConfiguration("pixelWeather.units")
            ) {
                provider.refresh(true);
            }
            if (e.affectsConfiguration("pixelWeather.refreshMinutes")) provider.schedule();
            if (e.affectsConfiguration("pixelWeather.companions.localFolder")) {
                provider.updateWebviewRoots();
            }
            if (e.affectsConfiguration("pixelWeather.companions")) {
                provider.resolveCompanions().then(() => provider.post());
                return;
            }
            provider.post();
        }),
        {
            dispose: () => {
                clearInterval(provider.timer);
                clearTimeout(provider.retryTimer);
            },
        }
    );

    provider.schedule();
    provider.updateStatus();
    provider.resolveCompanions().then(() => provider.post());
    if (provider.isStale()) provider.refresh();
}

function deactivate() {}

module.exports = { activate, deactivate, _test: { geocode, fetchWeather, fetchExtras, detectLocation, fetchTerrain } };
