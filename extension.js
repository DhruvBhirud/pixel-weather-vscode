// Pixel Weather — extension host side.
// Fetches real weather (Open-Meteo, no API key) for an auto-detected or
// configured location and streams it to a pixel-art webview view. The view is
// a normal contributed webview view, so it can be dragged into any sidebar,
// the secondary sidebar or the bottom panel (next to Terminal).

const vscode = require("vscode");
const S = require("./media/shared.js");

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
    return { lat: pick.latitude, lon: pick.longitude, name: pick.name, country: pick.country || "" };
}

async function fetchWeather(loc, units) {
    const params = new URLSearchParams({
        latitude: String(loc.lat),
        longitude: String(loc.lon),
        current: [
            "temperature_2m", "apparent_temperature", "relative_humidity_2m", "is_day",
            "precipitation", "rain", "showers", "snowfall", "weather_code", "cloud_cover",
            "wind_speed_10m", "wind_direction_10m", "visibility", "uv_index",
        ].join(","),
        hourly: "temperature_2m,weather_code,precipitation_probability,precipitation,is_day",
        daily: "weather_code,sunrise,sunset,temperature_2m_max,temperature_2m_min,uv_index_max",
        timezone: "auto",
        forecast_days: "4",
        past_hours: "3",
        forecast_hours: "8",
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
        uv: c.uv_index,
        uvMax: first(d.uv_index_max),
        utcOffset: j.utc_offset_seconds || 0,
        localTime: c.time, // ISO, local to the location
        sunrise: first(d.sunrise),
        sunset: first(d.sunset),
        tMax: first(d.temperature_2m_max),
        tMin: first(d.temperature_2m_min),
        recentRain: S.rainedRecently(j.hourly, c.time),
        hours: S.nextHours(j.hourly, c.time, 6),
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

const MAX_PARTY = 6;

/** Look up a Pokémon by name or number on PokeAPI; returns { id, name } or throws. */
async function lookupPokemon(input) {
    const key = S.normalizePokemonName(input);
    if (!key) throw new Error(`"${input}" is not a valid Pokémon name or number`);
    try {
        const j = await getJson(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(key)}`, 15000);
        return { id: j.id, name: j.name };
    } catch (e) {
        if (/HTTP 404/.test(e.message)) throw new Error(`No Pokémon called "${input}"`);
        throw e;
    }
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
        this.party = []; // resolved Pokémon: [{ id, name }]
        this.status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
        this.status.command = "pixelWeather.focus";
        context.subscriptions.push(this.status);
    }

    cfg() {
        return vscode.workspace.getConfiguration("pixelWeather");
    }

    resolveWebviewView(view) {
        // Called again every time the view is moved to another container,
        // so all state lives here and is re-sent when the webview says "ready".
        this.view = view;
        const mediaRoot = vscode.Uri.joinPath(this.context.extensionUri, "media");
        view.webview.options = { enableScripts: true, localResourceRoots: [mediaRoot] };
        view.webview.html = this.html(view.webview);
        view.webview.onDidReceiveMessage((msg) => {
            if (msg.type === "ready") this.post();
            else if (msg.type === "refresh") this.refresh(true);
            else if (msg.type === "setLocation") vscode.commands.executeCommand("pixelWeather.setLocation");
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
            const [weather, extras] = await Promise.all([
                fetchWeather(loc, cfg.get("units", "celsius")),
                fetchExtras(loc),
            ]);
            this.data = { ...weather, ...extras };
            this.offline = false;
            await this.context.globalState.update("pixelWeather.lastData", this.data);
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

    /**
     * Resolve the configured party (names or numbers) to PokeAPI ids. Lookups are
     * cached in globalState so this only hits pokeapi.co for new names.
     */
    async resolveParty() {
        const cfg = this.cfg();
        if (!cfg.get("pokemon.enabled", false)) {
            this.party = [];
            return;
        }
        const names = (cfg.get("pokemon.party", []) || []).slice(0, MAX_PARTY);
        const cache = { ...(this.context.globalState.get("pixelWeather.pokeIds") || {}) };
        const out = [];
        const failed = [];
        for (const raw of names) {
            const key = S.normalizePokemonName(raw);
            if (!key) { failed.push(raw); continue; }
            if (!cache[key]) {
                try {
                    cache[key] = await lookupPokemon(key);
                } catch (e) {
                    failed.push(raw);
                    continue;
                }
            }
            out.push(cache[key]);
        }
        await this.context.globalState.update("pixelWeather.pokeIds", cache);
        this.party = out;
        if (failed.length) {
            vscode.window.showWarningMessage(`Pixel Weather: could not find ${failed.map((f) => `"${f}"`).join(", ")}`);
        }
    }

    pets() {
        const cfg = this.cfg();
        return {
            enabled: cfg.get("pokemon.enabled", false),
            party: this.party,
            shiny: cfg.get("pokemon.shiny", false),
            size: cfg.get("pokemon.size", 1),
        };
    }

    settings() {
        const cfg = this.cfg();
        return {
            pixelSize: cfg.get("pixelSize", 3),
            showInfo: cfg.get("showInfo", true),
            forceWeather: this.preview || cfg.get("forceWeather", "auto"),
            forceTime: cfg.get("forceTime", "auto"),
            sky: cfg.get("sky", "realistic"),
            motion: cfg.get("motion", "auto"),
            season: cfg.get("season", "auto"),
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
            pets: this.pets(),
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
        this.status.text = `${iconFor(d.code, d.isDay)} ${Math.round(d.temp)}${d.units}${this.offline ? " 📴" : ""}`;
        const place =
            `**${d.location.name || "Unknown"}**${d.location.country ? ", " + d.location.country : ""}` +
            (d.location.approx ? " _(approximate, from your IP address)_" : "");
        const lines = [
            place,
            `${desc} · ${Math.round(d.temp)}${d.units} (feels ${Math.round(d.feels)}${d.units})`,
            `Humidity ${d.humidity}% · Wind ${Math.round(d.windSpeed)} km/h · Clouds ${d.cloudCover}%`,
        ];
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
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: https://raw.githubusercontent.com; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${src("scene.css")}">
<title>Pixel Weather</title>
</head>
<body>
<canvas id="scene"></canvas>
<div id="pets" class="pets"></div>
<div id="info" class="info hidden">
  <div class="row1"><span id="temp"></span><span id="desc"></span></div>
  <div class="row2" id="place" title="Click to set a location"></div>
</div>
<div id="details" class="details hidden"></div>
<div id="msg" class="msg hidden"></div>
<script nonce="${nonce}" src="${src("shared.js")}"></script>
<script nonce="${nonce}" src="${src("astro.js")}"></script>
<script nonce="${nonce}" src="${src("scene.js")}"></script>
<script nonce="${nonce}" src="${src("pets.js")}"></script>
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

    const party = () => [...(provider.cfg().get("pokemon.party", []) || [])];
    const savePokemon = async (list, enable) => {
        const cfg = provider.cfg();
        await cfg.update("pokemon.party", list, vscode.ConfigurationTarget.Global);
        if (enable && !cfg.get("pokemon.enabled", false)) {
            await cfg.update("pokemon.enabled", true, vscode.ConfigurationTarget.Global);
        }
        // The config listener resolves the party and updates the view.
    };

    reg("pixelWeather.addPokemon", async () => {
        const list = party();
        if (list.length >= MAX_PARTY) {
            vscode.window.showWarningMessage(`Pixel Weather: the party is full (${MAX_PARTY}). Remove one first.`);
            return;
        }
        const value = await vscode.window.showInputBox({
            title: "Add a Pokémon companion",
            prompt: 'Name or Pokédex number, e.g. "pikachu", "Mr. Mime", "133"',
            ignoreFocusOut: true,
        });
        if (!value || !value.trim()) return;
        try {
            const mon = await vscode.window.withProgress(
                { location: vscode.ProgressLocation.Notification, title: `Looking up ${value.trim()}…` },
                () => lookupPokemon(value)
            );
            const cache = { ...(context.globalState.get("pixelWeather.pokeIds") || {}) };
            cache[mon.name] = mon;
            await context.globalState.update("pixelWeather.pokeIds", cache);
            await savePokemon([...list, mon.name], true);
        } catch (e) {
            vscode.window.showErrorMessage(`Pixel Weather: ${e.message}`);
        }
    });

    reg("pixelWeather.removePokemon", async () => {
        const list = party();
        if (!list.length) {
            vscode.window.showInformationMessage("Pixel Weather: no Pokémon in the party yet.");
            return;
        }
        const pick = await vscode.window.showQuickPick(
            list.map((name, i) => ({ label: name, index: i })),
            { title: "Remove a Pokémon companion" }
        );
        if (!pick) return;
        list.splice(pick.index, 1);
        await savePokemon(list, false);
    });

    reg("pixelWeather.togglePokemon", async () => {
        const cfg = provider.cfg();
        await cfg.update("pokemon.enabled", !cfg.get("pokemon.enabled", false), vscode.ConfigurationTarget.Global);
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
            if (e.affectsConfiguration("pixelWeather.pokemon")) {
                provider.resolveParty().then(() => provider.post());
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
    provider.resolveParty().then(() => provider.post());
    if (provider.isStale()) provider.refresh();
}

function deactivate() {}

module.exports = { activate, deactivate, _test: { geocode, fetchWeather, fetchExtras, detectLocation } };
