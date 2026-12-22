# Pixel Weather Live

A small, living pixel-art landscape for VS Code that shows the **real weather** where you are
(or anywhere you choose).

- **Real data**: [Open-Meteo](https://open-meteo.com), free, no API key. Your location is
  auto-detected from your IP address, or you can set a city or coordinates.
- **Changing weather**: clouds drift with the real wind speed and direction. You get rain
  (angled by the wind, with splashes), drizzle, freezing rain, snow that builds up on the
  hills and mountain caps and melts away later, hail that bounces, thunderstorms with
  lightning and flashes, fog banks, and solid cloud cover on grey days. When the weather
  changes, the scene fades from one state to the next.
- **Day and night**: the sky colours follow the real sunrise and sunset at the location. The
  sun moves across the sky, the moon shows its real phase, and at night there are twinkling
  stars and the odd shooting star. Birds fly by on clear days.
- **Same mountains for each place**: the landscape is generated from the location's
  coordinates, so each place always looks the same.
- **Put it anywhere**: drag the view into the Explorer, Source Control, the bottom panel next
  to Terminal, or the secondary sidebar.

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
| Auto-detect again | `Pixel Weather: Use Current Location` |
| Preview a weather type | ☁ button → pick thunderstorm, snow, … (temporary) |
| Details | hover the scene |

## Settings

| Setting | Default | |
| --- | --- | --- |
| `pixelWeather.location` | `""` | City (`Pune`, `Paris, France`) or `lat,lon`. Empty = auto-detect |
| `pixelWeather.units` | `celsius` | `celsius` / `fahrenheit` |
| `pixelWeather.refreshMinutes` | `15` | How often to fetch new weather |
| `pixelWeather.pixelSize` | `3` | Size of one art pixel on screen |
| `pixelWeather.sky` | `realistic` | `theme` = see-through sky that blends with your theme |
| `pixelWeather.showInfo` | `true` | Show temperature, conditions and place on the scene |
| `pixelWeather.statusBar` | `true` | Show the temperature in the status bar |
| `pixelWeather.forceWeather` | `auto` | Always show one weather type |
| `pixelWeather.forceTime` | `auto` | Always show one time of day |

## Privacy

To auto-detect your location, the extension sends a request to ipapi.co (and, if that fails,
ipwho.is or geojs.io). Weather and place-name lookups go to open-meteo.com. Nothing else is
sent anywhere. If you set `pixelWeather.location`, the IP lookup is never made.

## Building

You don't need Node for this:

```sh
python tools/make_icon.py    # regenerate media/icon.png (optional)
python tools/build_vsix.py   # -> pixel-weather-live-<version>.vsix
code --install-extension pixel-weather-live-1.0.0.vsix
```
