# Pixel Weather Live

A small, living pixel-art landscape for VS Code that shows the **real weather** where you are
(or anywhere you choose).

- **Real data**: [Open-Meteo](https://open-meteo.com), free, no API key. Your location is
  auto-detected from your IP address (marked *approx.*), or you can set a city or coordinates.
- **Changing weather**: clouds drift with the real wind speed and direction. You get rain
  (angled by the wind, with splashes), drizzle, freezing rain, snow that builds up on the
  hills and mountain caps and melts away later, hail that bounces, thunderstorms with
  lightning, fog banks, and solid cloud cover on grey days. Trees sway in the wind, and
  strong gusts leave streaks. When the weather changes, the scene fades from one state to
  the next.
- **Rainbows and northern lights**: a rainbow appears opposite the sun when it comes out
  after rain. Far north or south, the aurora shows on clear nights, using NOAA's live Kp
  index to judge how likely it is.
- **Seasons**: spring blossoms and flowers, green summers, orange and red autumns, bare
  winter trees. Based on the date and the hemisphere; the tropics stay green.
- **Day and night**: the sky colours follow the real sunrise and sunset. The moon rises and
  sets at its real times, sits where it really is in the sky, and shows its real phase
  (sometimes in daylight too). At night there are twinkling stars and the odd shooting star.
  Birds fly by on clear days.
- **Forecast on hover**: hover the temperature for the next 6 hours, the next 3 days, UV
  index, air quality, sunrise/sunset and moonrise/moonset.
- **Same mountains for each place**: the landscape is generated from the location's
  coordinates, so each place always looks the same.
- **Put it anywhere**: drag the view into the Explorer, Source Control, the bottom panel next
  to Terminal, or the secondary sidebar.
- **Works offline**: without a connection it keeps showing the last weather, tagged with its
  age, and retries every couple of minutes.

## Moving the view

- **Drag and drop**: drag the **Scene** view header (or the activity-bar icon) into any
  sidebar or panel.
- Or use the **⇄ Move** button in the view's title bar, or the Command Palette:
  - `Pixel Weather: Move Scene to Bottom Panel` (pick *New Panel Entry*, or *Terminal* to
    share its panel)
  - `Pixel Weather: Move Scene to Explorer`
  - `Pixel Weather: Move Scene to Source Control`
  - `Pixel Weather: Move Scene to…` (choose any place)
- To put it back where it started: right-click the view header → **Reset Location**.

## Using it

| Action | How |
| --- | --- |
| Refresh | ⟳ button, or double-click the scene |
| Change location | 📍 button, click the place name, or `Pixel Weather: Set Location…` |
| Auto-detect again (e.g. after switching VPN) | `Pixel Weather: Use Current Location` |
| Preview a weather type | ☁ button → pick thunderstorm, snow, rainbow, aurora… (temporary) |
| Details and forecast | hover the temperature in the top-right corner |

## Settings

| Setting | Default | |
| --- | --- | --- |
| `pixelWeather.location` | `""` | City (`Pune`, `Paris, France`) or `lat,lon`. Empty = auto-detect |
| `pixelWeather.units` | `celsius` | `celsius` / `fahrenheit` |
| `pixelWeather.refreshMinutes` | `15` | How often to fetch new weather |
| `pixelWeather.pixelSize` | `3` | Size of one art pixel on screen |
| `pixelWeather.sky` | `realistic` | `theme` = see-through sky that blends with your theme |
| `pixelWeather.season` | `auto` | Force `spring`, `summer`, `autumn` or `winter` |
| `pixelWeather.motion` | `auto` | `full`, `reduced` (10 fps, no lightning flash), `still` (a picture redrawn twice a minute). `auto` follows your OS reduce-motion setting |
| `pixelWeather.showInfo` | `true` | Show temperature, conditions and place on the scene |
| `pixelWeather.statusBar` | `true` | Show the temperature in the status bar |
| `pixelWeather.forceWeather` | `auto` | Always show one weather type |
| `pixelWeather.forceTime` | `auto` | Always show one time of day |

## Privacy

- **Auto-detect** sends one request to ipapi.co (or, if that fails, ipwho.is or geojs.io) and
  caches the answer for 3 hours. If you set `pixelWeather.location`, this never happens.
- **Weather, forecast, UV, air quality and place search** go to open-meteo.com.
- **Aurora**: only for locations above 45° latitude, the current Kp index is read from NOAA
  (services.swpc.noaa.gov).
- Nothing else is sent anywhere, and there is no telemetry.

## Development

```sh
npm test                     # unit tests (Node 18+, no install needed)
python tools/build_vsix.py   # -> pixel-weather-live-<version>.vsix, no Node needed
code --install-extension pixel-weather-live-<version>.vsix
python tools/make_icon.py    # regenerate media/icon.png (optional)
```

## Releasing

GitHub Actions does the work:

- **CI** (every push and pull request): runs the tests and builds the `.vsix` with the
  official `vsce` packager. The file is attached to the run as an artifact.
- **Release** (on a `v*.*.*` tag): runs the tests, checks the tag matches `package.json`,
  builds the `.vsix`, creates a GitHub Release with it, then publishes to the VS Code
  Marketplace and Open VSX.

To release:

1. Raise `version` in `package.json` and add a `CHANGELOG.md` entry; commit and push.
2. Tag it: `git tag v1.1.0` then `git push origin v1.1.0`.

### One-time setup: VS Code Marketplace (Trusted Publishing, no token)

The workflow signs in to the Marketplace with GitHub's OIDC identity, so no token is stored
or renewed. Azure DevOps "global" tokens (*All accessible organizations*) are being retired,
so this is the recommended way.

1. Open the [publisher management page](https://marketplace.visualstudio.com/manage), select
   the publisher, then **Trusted Publishing → Create**.
2. Fill in:

   | Field | Value |
   | --- | --- |
   | Policy name | `Release workflow` |
   | Repository owner | `DhruvBhirud` |
   | Repository | `pixel-weather-vscode` |
   | Workflow | `release.yml` |
   | Environment | *(leave empty)* |

3. Select **Create**.

Fallback: if a `VSCE_PAT` repository secret exists, the workflow uses it instead. It must be
an **organization-scoped** Azure DevOps token (pick a specific organization, scope
**Marketplace → Manage**).

### Optional: Open VSX

Add an `OVSX_PAT` secret (GitHub repo → **Settings → Secrets and variables → Actions**) with a
token from [open-vsx.org](https://open-vsx.org) user settings. Create the namespace once
first: `npx ovsx create-namespace DhruvBhirud -p <token>`. Without the secret, Open VSX is
skipped with a note in the run.
