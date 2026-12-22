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
  index to judge how likely and how strong it is. In a geomagnetic storm (high Kp) the
  curtains grow taller and brighter, a second band appears, and the tops turn red.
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
- **Touch the weather**: drag across the scene to blow rain, snow and hail away, push the
  clouds, clear the fog and sweep snow off the ground. Click things to make them react
  (see [Interacting with the scene](#interacting-with-the-scene)).
- **Pokémon mode** (optional): keep up to six Pokémon as pets that wander the landscape and
  react to the weather (see [Pokémon mode](#pok%C3%A9mon-mode)).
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
| Refresh | ⟳ button |
| Change location | 📍 button, click the place name, or `Pixel Weather: Set Location…` |
| Auto-detect again (e.g. after switching VPN) | `Pixel Weather: Use Current Location` |
| Preview a weather type | ☁ button → pick thunderstorm, snow, rainbow, aurora, aurora storm… (temporary) |
| Details and forecast | hover the temperature in the top-right corner |

## Interacting with the scene

| Do this | What happens |
| --- | --- |
| Drag across the sky | A gust: rain, snow and hail are blown away, clouds are pushed along, birds scatter |
| Drag along the ground | Sweeps snow off the ground (it slowly settles back while it keeps snowing) |
| Drag through fog | Clears a gap that slowly fills in again |
| Move the pointer | A gentle breeze nudges nearby flakes and drops, and thins the fog a little |
| Click a tree | It shakes: blossoms, leaves or snow fall off, depending on the season |
| Click a cloud | A short shower falls from it; in a thunderstorm it may throw a lightning bolt |
| Click the sun or moon | A sparkle |
| Click the ground | A puff of snow, a splash in rain, or petals and leaves |
| Click the sky | A shooting star at night, a small flock of birds by day; lightning in a storm |
| Hover the aurora during a storm | The curtains flare up |

## Pokémon mode

Off by default. Turn it on with `pixelWeather.pokemon.enabled`, or use the buttons in the
view's title bar (`…` menu):

- `Pixel Weather: Add a Pokémon Companion…`: type a name (`pikachu`, `Mr. Mime`, `Farfetch'd`) or a
  Pokédex number. It is checked against PokeAPI and added to your party (up to 6).
- `Pixel Weather: Remove a Pokémon Companion…`: pick one to remove.
- `Pixel Weather: Toggle Pokémon Mode`.

The pets walk around, rest, and hop now and then. They hurry in rain and thunder, slow down
in snow and heat, shiver in the cold, leave a trail through the snow, and fall asleep at
night. Click one to wake it or make it hop; drag one to pick it up and let go to drop it.
Lightning startles them.

Sprites are the animated Black/White sprites from
[PokeAPI/sprites](https://github.com/PokeAPI/sprites), with the Showdown and static sprites
as a fallback. They are loaded when the scene opens and are not bundled with the extension.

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
| `pixelWeather.pokemon.enabled` | `false` | Show Pokémon pets in the scene |
| `pixelWeather.pokemon.party` | `["pikachu"]` | Names or Pokédex numbers, up to 6 |
| `pixelWeather.pokemon.shiny` | `false` | Use the shiny sprites |
| `pixelWeather.pokemon.size` | `1` | Sprite scale (0.5–3) |

## Privacy

- **Auto-detect** sends one request to ipapi.co (or, if that fails, ipwho.is or geojs.io) and
  caches the answer for 3 hours. If you set `pixelWeather.location`, this never happens.
- **Weather, forecast, UV, air quality and place search** go to open-meteo.com.
- **Aurora**: only for locations above 45° latitude, the current Kp index is read from NOAA
  (services.swpc.noaa.gov).
- **Pokémon mode**, only when it is enabled: names are looked up once on pokeapi.co (the
  answer is cached), and sprites load from raw.githubusercontent.com.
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

## Legal

Pokémon and Pokémon character names are trademarks of Nintendo, Game Freak and The Pokémon
Company. This extension is not affiliated with or endorsed by them. No Pokémon artwork is
included in the extension; Pokémon mode loads sprites from the PokeAPI/sprites repository at
runtime, only when you turn it on.
