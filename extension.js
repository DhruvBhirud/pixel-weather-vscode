// Pixel Weather — extension host side.
// Fetches real weather (Open-Meteo, no API key) for an auto-detected or
// configured location and streams it to a pixel-art webview view. The view is
// a normal contributed webview view, so it can be dragged into any sidebar,
// the secondary sidebar or the bottom panel (next to Terminal).

const vscode = require("vscode");

const VIEW_ID = "pixelWeather.scene";
const UA = { "User-Agent": "pixel-weather-vscode" };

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

/** Resolve the user's location from their public IP, trying several free services. */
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
            if (Number.isFinite(loc.lat) && Number.isFinite(loc.lon)) return loc;
        } catch (e) {
            lastErr = e;
        }
    }
    throw new Error(`Could not detect location (${lastErr ? lastErr.message : "unknown"})`);
}

/** Resolve a typed location: "lat,lon" or a place name via Open-Meteo geocoding. */
async function geocode(query) {
    const m = query.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
    if (m) {
        const lat = parseFloat(m[1]);
        const lon = parseFloat(m[2]);
        return { lat, lon, name: `${lat.toFixed(2)}, ${lon.toFixed(2)}`, country: "" };
    }
    // "Paris, France" -> search "Paris", prefer a result matching "France".
    const [place, ...rest] = query.split(",").map((s) => s.trim());
    const hint = rest.join(" ").toLowerCase();
    const url =
        "https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=" +
        encodeURIComponent(place);
    const j = await getJson(url);
    const results = j.results || [];
    if (!results.length) throw new Error(`Location "${query}" not found`);
    const pick =
        (hint &&
            results.find((r) =>
                [r.country, r.country_code, r.admin1, r.admin2]
                    .filter(Boolean)
                    .some((v) => v.toLowerCase().includes(hint))
            )) ||
        results[0];
    return {
        lat: pick.latitude,
        lon: pick.longitude,
        name: pick.name,
        country: pick.country || "",
    };
}

async function fetchWeather(loc, units) {
    const params = new URLSearchParams({
        latitude: String(loc.lat),
        longitude: String(loc.lon),
        current: [
            "temperature_2m",
            "apparent_temperature",
            "relative_humidity_2m",
            "is_day",
            "precipitation",
            "rain",
            "showers",
            "snowfall",
            "weather_code",
            "cloud_cover",
            "wind_speed_10m",
            "wind_direction_10m",
            "visibility",
        ].join(","),
        daily: "sunrise,sunset,temperature_2m_max,temperature_2m_min",
        timezone: "auto",
        forecast_days: "1",
        wind_speed_unit: "kmh",
        temperature_unit: units === "fahrenheit" ? "fahrenheit" : "celsius",
    });
    const j = await getJson(`https://api.open-meteo.com/v1/forecast?${params}`);
    const c = j.current;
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
        cloudCover: c.cloud_cover,
        windSpeed: c.wind_speed_10m,
        windDir: c.wind_direction_10m,
        visibility: c.visibility,
        utcOffset: j.utc_offset_seconds || 0,
        localTime: c.time, // ISO, local to the location
        sunrise: j.daily && j.daily.sunrise ? j.daily.sunrise[0] : null,
        sunset: j.daily && j.daily.sunset ? j.daily.sunset[0] : null,
        tMax: j.daily && j.daily.temperature_2m_max ? j.daily.temperature_2m_max[0] : null,
        tMin: j.daily && j.daily.temperature_2m_min ? j.daily.temperature_2m_min[0] : null,
        fetchedAt: Date.now(),
    };
}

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

function iconFor(code, isDay) {
    if (code >= 95) return "⛈️";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "❄️";
    if (code >= 51) return "🌧️";
    if (code === 45 || code === 48) return "🌫️";
    if (code === 3) return "☁️";
    if (code === 2) return isDay ? "⛅" : "☁️";
    return isDay ? "☀️" : "🌙";
}

class WeatherProvider {
    constructor(context) {
        this.context = context;
        this.view = undefined;
        this.data = context.globalState.get("pixelWeather.lastData");
        this.error = undefined;
        this.loading = false;
        this.timer = undefined;
        this.preview = undefined; // temporary preview weather, not persisted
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

    async refresh(userInitiated = false) {
        if (this.loading) return;
        this.loading = true;
        this.error = undefined;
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
                loc = await detectLocation();
            }
            this.data = await fetchWeather(loc, cfg.get("units", "celsius"));
            await this.context.globalState.update("pixelWeather.lastData", this.data);
        } catch (e) {
            this.error = e && e.message ? e.message : String(e);
            if (userInitiated) vscode.window.showWarningMessage(`Pixel Weather: ${this.error}`);
        } finally {
            this.loading = false;
            this.post();
        }
    }

    settings() {
        const cfg = this.cfg();
        return {
            pixelSize: cfg.get("pixelSize", 3),
            showInfo: cfg.get("showInfo", true),
            forceWeather: this.preview || cfg.get("forceWeather", "auto"),
            forceTime: cfg.get("forceTime", "auto"),
            sky: cfg.get("sky", "realistic"),
        };
    }

    post() {
        this.updateStatus();
        if (!this.view) return;
        const d = this.data;
        this.view.webview.postMessage({
            type: "state",
            data: d ? { ...d, description: WMO[d.code] || "Unknown" } : null,
            error: this.error,
            loading: this.loading,
            settings: this.settings(),
        });
        if (d) {
            this.view.description = `${Math.round(d.temp)}${d.units} · ${d.location.name || ""}`;
        }
    }

    updateStatus() {
        const d = this.data;
        if (!this.cfg().get("statusBar", true) || !d) {
            this.status.hide();
            return;
        }
        const desc = WMO[d.code] || "";
        this.status.text = `${iconFor(d.code, d.isDay)} ${Math.round(d.temp)}${d.units}`;
        const md = new vscode.MarkdownString(
            `**${d.location.name || "Unknown"}**${d.location.country ? ", " + d.location.country : ""}\n\n` +
                `${desc} · ${Math.round(d.temp)}${d.units} (feels ${Math.round(d.feels)}${d.units})\n\n` +
                `Humidity ${d.humidity}% · Wind ${Math.round(d.windSpeed)} km/h · Clouds ${d.cloudCover}%`
        );
        this.status.tooltip = md;
        this.status.show();
    }

    html(webview) {
        const media = vscode.Uri.joinPath(this.context.extensionUri, "media");
        const script = webview.asWebviewUri(vscode.Uri.joinPath(media, "scene.js"));
        const style = webview.asWebviewUri(vscode.Uri.joinPath(media, "scene.css"));
        const nonce = [...Array(32)].map(() => Math.random().toString(36)[2]).join("");
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${style}">
<title>Pixel Weather</title>
</head>
<body>
<canvas id="scene"></canvas>
<div id="info" class="info hidden">
  <div class="row1"><span id="temp"></span><span id="desc"></span></div>
  <div class="row2" id="place"></div>
</div>
<div id="details" class="details hidden"></div>
<div id="msg" class="msg hidden"></div>
<script nonce="${nonce}" src="${script}"></script>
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
        await provider.cfg().update("location", "", vscode.ConfigurationTarget.Global);
    });

    reg("pixelWeather.previewWeather", async () => {
        const types = [
            "auto",
            "clear",
            "partly-cloudy",
            "overcast",
            "fog",
            "drizzle",
            "rain",
            "heavy-rain",
            "snow",
            "heavy-snow",
            "thunderstorm",
            "hail",
        ];
        const pick = await vscode.window.showQuickPick(
            types.map((t) => ({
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
            provider.post();
        }),
        { dispose: () => clearInterval(provider.timer) }
    );

    provider.schedule();
    provider.updateStatus();
    if (provider.isStale()) provider.refresh();
}

function deactivate() {}

module.exports = { activate, deactivate };
