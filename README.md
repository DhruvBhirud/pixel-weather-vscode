<p align="center">
  <img src="media/icon.png" alt="Pixel Weather Live icon" width="84" />
</p>

<h1 align="center">Pixel Weather Live</h1>

<p align="center">
  <strong>Turn your VS Code sidebar into a cozy, living pixel-art window onto the real weather outside.</strong><br/>
  Zero API keys. Zero telemetry. Interactive physics, biomes, retro palettes, ambient audio, and optional companions.
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-1.7.0-5c7cfa?style=flat-square" />
  <img alt="No API Key" src="https://img.shields.io/badge/API%20key-none%20needed-2f9e44?style=flat-square" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-495057?style=flat-square" />
  <img alt="VS Code" src="https://img.shields.io/badge/VS%20Code-%5E1.82.0-007acc?style=flat-square" />
</p>

![Aurora storm over an alpine cabin in Tromsø, Norway](screenshots/01-aurora-storm.png)

---

## Why you'll love it

- **Real weather, alive in pixels** — powered by [Open-Meteo](https://open-meteo.com) (free, no key). Clouds drift with the real wind speed and direction; rain slants and forms rippling puddles; snow piles up on roofs and hills and melts when temperatures rise; hail bounces; lightning flashes across stormy skies; rainbows appear after rain; and high latitudes get live **northern & southern lights** driven by NOAA's Kp index.
- **Eleven handcrafted procedural biomes** — `auto` measures the real place (terrain height and relief, distance to the sea, five years of climate, population) and picks **meadow**, **alpine**, **desert**, **coastal** (with shimmering moon & sun reflections, and palms in the tropics), **city** (a layered skyline of glass, brick and stone towers over a street with lamps and traffic; lights come on window by window from dusk, under a city glow; click a building to switch its lights), **rainforest**, **savanna**, **steppe**, **mediterranean**, **taiga**, or **tundra**. Switch or preview any biome instantly from the toolbar.
- **Cozy details & astronomy** — toggle a **cabin** with a glowing dusk window and wind-blown chimney smoke, or a **tent** with a flickering campfire. Real sunrise/sunset sky gradients, accurate moon phase and sky position, twinkling stars, **annual meteor showers** (Perseids, Geminids, and more), warm **fireflies**, and **heat shimmer** on blazing days.
- **Retro color palettes** — switch from `realistic` or transparent `theme` blending to **Game Boy**, **Sakura**, **PICO-8**, or **Nord**.
- **Interactive scene** — drag across the sky to blow rain and clouds, sweep snow off the ground, clear gaps in fog, shake trees, squeeze rain clouds, wish on stars, and poke the cabin chimney or campfire.
- **Optional ambient audio** — synthesized locally with the **Web Audio API** (zero audio files, zero network calls): rain patter, wind, distant thunder, and warm night crickets. Off by default with a one-click title-bar toggle.
- **Optional companions** — keep up to 6 wandering pixel companions that react to weather, greet each other, huddle during storms, hop together under auroras, chase fireflies and leaves, shelter from storms, jump in puddles, and dress for the weather (umbrellas, raincoats, beanies, scarves, sun hats, lanterns), or load your own offline sprites.
- **Built for developers** — pin the forecast card with a 12-hour pixel sparkline, save & switch favorite cities, opt in to gentle weather alerts, export crisp PNG snapshots, works offline, and moves anywhere (sidebar, secondary sidebar, or bottom panel).

---

## Biomes & Landscapes

| Alpine Aurora Storm | Spring Meadow & Cabin |
| :---: | :---: |
| ![Aurora storm over Tromsø](screenshots/01-aurora-storm.png) | ![Spring meadow in Kyoto](screenshots/02-meadow-spring.png) |
| **Desert Dunes & Campfire at Dusk** | **Coastal Night & Ocean Ripples** |
| ![Desert dusk in Dubai](screenshots/04-desert-dusk.png) | ![Coastal night in Sydney](screenshots/05-coastal-night.png) |
| **City Skyline at Night** | **Autumn Rain & Puddles** |
| ![City night in New York](screenshots/06-city-night.png) | ![Autumn rain in London](screenshots/09-autumn-rain.png) |

With `pixelWeather.biome` set to `auto`, the landscape is chosen from measurements of the location, checked in this order:

| Biome | When | Examples |
| --- | --- | --- |
| alpine | real mountains (over 1,000 m of relief within 25 km, from 800 m up) or above 2,500 m | Zermatt, Kathmandu, La Paz |
| tundra | no month above 10 °C, or a mild subpolar climate with few warm months | Utqiagvik, Svalbard, Reykjavik |
| taiga | few warm months and hard winters (boreal forest) | Yakutsk, Fairbanks, Rovaniemi, Tromsø |
| desert | arid by the Köppen rule (rain against temperature), including very hot semi-arid places | Dubai, Cairo, Phoenix, Alice Springs |
| coastal | the sea within 10 km (palms when tropical) | Mumbai, Sydney, Lisbon, Singapore |
| city | a named place of 500,000 people or more | Pune, London, Paris, Delhi |
| rainforest | tropical and wet all year, or a monsoon that makes up for a short dry season | Manaus, Borneo, Iquitos |
| savanna | tropical with a long dry season | Serengeti, Kinshasa, the Deccan, northern Australia |
| steppe | semi-arid, or hard winters with little rain | Mongolia, Kazakhstan, the Great Plains |
| mediterranean | dry summers and wet, mild winters | Tuscany, Andalusia, Madrid, central California |
| meadow | everywhere else | Iowa farmland, the Cotswolds, central Germany |

The measurement is cached for six months per location. The reason is shown when you hover the place name and in **Preview a Biome…**. Offline, a rough guess from latitude is used until it can be measured.

---

## Dynamic Weather

| Rainbow After Rain | Heavy Alpine Snow |
| :---: | :---: |
| ![Rainbow over Zurich](screenshots/03-rainbow.png) | ![Heavy snow in Zermatt](screenshots/07-alpine-snow.png) |

<p align="center">
  <strong>City Thunderstorm at Dusk</strong><br/>
  <img src="screenshots/08-thunderstorm.png" alt="Thunderstorm over Mumbai" width="100%" />
</p>

---

## Retro Color Palettes

Set `pixelWeather.sky` to `realistic`, `theme` (transparent blend with your VS Code theme), or one of four retro palettes:

| Game Boy | Sakura |
| :---: | :---: |
| ![Game Boy palette](screenshots/10-palette-gameboy.png) | ![Sakura palette](screenshots/11-palette-sakura.png) |
| **PICO-8** | **Nord** |
| ![PICO-8 palette](screenshots/12-palette-pico8.png) | ![Nord palette](screenshots/13-palette-nord.png) |

---

## Quick Start

1. Install **Pixel Weather Live** from the VS Code Marketplace (or Open VSX).
2. Click the **Pixel Weather** icon in the Activity Bar — your local weather loads automatically (no setup or API key needed).
3. Drag the view into **Explorer**, **Source Control**, the **Secondary Sidebar**, or the **Bottom Panel** next to your Terminal.

| Toolbar / Action | How |
| --- | --- |
| Refresh weather | `⟳` button |
| Switch / save locations | `📍` button, click the place name, or `Pixel Weather: Switch Saved Location…` |
| Preview weather | `☁` button → thunderstorm, snow, rainbow, aurora, aurora storm… |
| Preview biome | `🗺` button → any of the eleven biomes, or `auto` |
| Preview time of day | `Pixel Weather: Preview Time of Day…` (`dawn`, `day`, `dusk`, `night`) |
| Toggle ambient sound | `🔊` button (off by default) |
| Move the view | `⇄` button, drag & drop, or `Pixel Weather: Move Scene to…` |
| Details & 12h sparkline | Hover the temperature; **click** it to pin/unpin the card |
| Export snapshot | `Pixel Weather: Save Snapshot as PNG…` |

---

## Interactive Scene

| Do this | What happens |
| --- | --- |
| Drag across the sky | Gust of wind blows rain, snow & hail, pushes clouds, scatters birds |
| Drag along the ground | Sweeps snow away (slowly refills while it keeps snowing) |
| Drag through fog | Clears a gap that gently drifts back |
| Click a tree | Shakes off blossoms, autumn leaves, or snow |
| Click a cloud | Triggers a local shower (or a lightning bolt during storms) |
| Click the cabin / tent | Puffs chimney smoke or sparks the campfire |
| Click the sun / moon | Sparkle burst |
| Click the sky | Wishing shooting star at night, flock of birds by day, bolt in a storm |
| Hover the aurora | Makes the curtains flare up |

---

## Clock Dial (Optional)

Turn the sky into a 24-hour clock with **Toggle Clock Dial** in the view's `…` menu, or
`pixelWeather.clock.enabled`. Hour marks run along the top and side borders, and the sun
and moon are the hand:

- **By day the sun** points at the time, from sunrise on the left to sunset on the right.
- **By night the moon** takes over on the same arc, from sunset to sunrise, showing its real
  phase (a faint rim keeps even a new moon in view).
- Each half gets the whole dial, so the marks follow the real length of the day: short
  winter days have fewer hours on the sun's half and more on the moon's. Orange marks at
  the ends show sunrise and sunset, and the hour nearest the time is highlighted.
- `pixelWeather.clock.format`: `24h` (00 to 23) or `12h` (1 to 12: twelve for the sun,
  twelve for the moon).

## Party Mode (Optional)

**Toggle Party Mode** in the view's `…` menu (or `pixelWeather.party.enabled`) turns the
scene into a club:

- A **disco ball** drops in on its string, its mirrored facets turning; click it for a spin
  and a burst of sparkles.
- The scene dims, **coloured beams** sweep from the ball, spots move across the floor, and
  mirror reflections drift over everything, all on a 120 BPM beat.
- **Companions gather under the ball and dance**: a hop on every beat, a turn every two, each one
  glowing in the colour of its beam. Memes throw in their own moves. Fight mode pauses
  while the party is on.
- With ambient sound on, a **club beat** plays in time with the lights (kick, hi-hat, clap,
  bass), made in the browser like the rest of the sound.
- Colours change at most twice a second and there is no full-screen flash. With reduced
  motion the lights change every four beats and the companions hop every other beat.

## Companions (Optional)

Off by default. Enable with `pixelWeather.companions.enabled` or via the view title bar `…` menu:

- `Pixel Weather: Add a Companion…` — first pick a category, then a name (up to 6 companions):
  - **AI agents**: the 12 built-in mascots, each with the weapon it fights with.
  - **Memes**: 10 built-in pixel takes on famous animal memes, each with its own move.
  - **Anime**: pick a series, then a character. **Pokémon** is the only series for now:
    the full list of 1,025 characters, searchable by name or number (`#25`), with an option
    to type a name. The list is cached for a month, so it also works offline once loaded.
- `Pixel Weather: Remove a Companion…`
- `Pixel Weather: Toggle Companions`
- `Pixel Weather: Toggle Companion Fight Mode`

Companions wander, rest, sleep at night, leave trails in snow, jump when startled by lightning, greet neighbors (`♥` / `♪`), huddle in thunderstorms or cold snow, hop together under auroras (`✨`), and chase fireflies and falling leaves. Click to wake/play or drag to pick them up.

### Weather and biome behaviour

| When | What companions do |
| --- | --- |
| Thunderstorm, hail or heavy rain | Run for the cabin or tent (in lightning they avoid trees), or under a tree; huddle together if there is no shelter |
| Light or moderate rain, or wet puddles after rain | Jump in puddles to splash |
| Freezing weather | Slide across icy puddles |
| Strong wind | Get pushed downwind and walk slower into it; floating mascots sway |
| Fog | Wander slower, and wonder about it (`?`) |
| Snow | Shiver, catch snowflakes, leave trails |
| Rainbow | Stop, hop and look (`🌈`) |
| Desert heat | Rest in the shade of a cactus or the tent (`💦`) |
| Coast | Walkers stay on the sand; on hot days they wade and splash at the shore, otherwise they stop to look at the sea |
| City | Walk a little faster, and stay up later at night |
| Mountains | Feel the cold sooner (beanie and scarf from 8 °C) |

### Accessories

| Weather | Accessory |
| --- | --- |
| Rain | An umbrella (each companion has its own colour), tilted by the wind; blown inside out in gusts over 30 km/h |
| Storm or rain in strong wind | A yellow sou'wester and raincoat |
| Hail | A hard hat |
| Cold or snow | A knitted beanie and a scarf |
| Hot sun or high UV | A straw sun hat |
| Dark or foggy | A glowing lantern |
| Asleep | A nightcap |

Accessories are placed from each sprite's measured head and body, so they fit the AI
mascots and character sprites alike.

### Fight mode

Turn on `pixelWeather.companions.fight` (or **Toggle Companion Fight Mode**) with two or more companions and
they battle:

- Each companion has an **HP bar** and attacks the nearest rival; faster companions attack more often.
- **Anime characters** fight with moves from their own types (Thunderbolt, Flamethrower,
  Water Gun, Ice Beam, Shadow Ball, Earthquake and so on), with HP, attack, defence and speed
  from their base stats. Type matchups apply: "Super effective!" and "Not very effective".
- **AI agents** fight with weapons:

  | Agent | Weapon | | Agent | Weapon |
  | --- | --- | --- | --- | --- |
  | Claude | sword | | Ollama | llama spit |
  | Gemini | twin laser gun | | DeepSeek | water spout |
  | Muse | magic wand | | Hugging Face | boxing gloves |
  | ChatGPT | blaster | | Le Chat | claws |
  | Copilot | hammer | | Grok | railgun |
  | Clippy | paperclip boomerang | | Perplexity | bow |

- **Memes** fight with their own gimmicks: Banana Cat throws banana peels, Huh Cat shouts
  "HUH?!", Spinning Cat spins into you, Chipi Cat dances up sparkles, Floppa pounces, the
  Dancing Raccoon throws trash, Sad Hamster plays the sad violin, Baby Hippo bites, Shiba
  barks, and Capybara sends a wave of calm.
- **The weather joins in**: rain powers up water moves and weakens fire, strong sun does the
  opposite, thunder boosts electric, snow boosts ice, night boosts ghost and dark, strong
  wind boosts flying, and fog makes attacks miss.
- **Hits land with weight**: a short freeze frame on impact, knockback, camera shake, a
  pale bar showing the damage just taken, critical hits (1 in 16, 1.5x), and dodges that
  favour the faster companion. Big moves wind up first, and a companion low on HP can unleash one
  **super move** per round.
- **Rounds play out like a film**: letterbox bars and "ROUND 1", "FIGHT!"; the finishing blow
  flashes the screen, shows "K.O.!" and plays in slow motion; the winner celebrates under
  confetti. Knocked-out companions stay down until the next round.
- **Respawn countdown**: after each round a "Next round in 15s" bar appears with a **Skip**
  button. Change the wait with `pixelWeather.companions.respawnSeconds` (0 to 600).
- **HUD language**: switch it with the **अ/A** button in the corner of the fight, **Fight
  Language…** in the view's `…` menu, or `pixelWeather.companions.fightLanguage`. It writes the banners, countdown and
  damage words in Devanagari, Hinglish style: the English words, spelled out in Hindi,
  Marathi or Sanskrit orthography, with Devanagari digits and the matching Tiro Devanagari
  font (bundled, works offline):

  | | English | हिन्दी | मराठी | संस्कृतम् |
  | --- | --- | --- | --- | --- |
  | Round | ROUND 1 | राउंड १ | राऊंड १ | राउण्ड् १ |
  | Start | FIGHT! | फाइट! | फाईट! | फाइट्! |
  | Knockout | K.O.! | के.ओ.! | के.ओ.! | के.ओ.! |
  | Winner | Claude wins! | Claude विन्स! | Claude विन्स! | Claude विन्स्! |
  | Super effective | Super effective! | सुपर इफेक्टिव! | सुपर इफेक्टिव्ह! | सुपर् इफेक्टिव्! |
  | Skip | Skip | स्किप | स्किप | स्किप् |

  Companion and move names are not changed.
- Drag a companion out of the fight to save it.

### AI mascots

Twelve original pixel mascots are built in. They are drawn by the extension itself, so they
work offline and need no network:

| Mascot | Name to use | | Mascot | Name to use |
| --- | --- | --- | --- | --- |
| Claude | `claude` | | Ollama | `ollama` |
| Gemini | `gemini` | | DeepSeek | `deepseek` |
| Muse | `muse` | | Hugging Face | `huggingface` |
| ChatGPT | `chatgpt` | | Le Chat | `mistral` |
| Copilot | `copilot` | | Grok | `grok` |
| Clippy | `clippy` | | Perplexity | `perplexity` |

Walkers step as they move; Gemini, Muse, DeepSeek, Hugging Face, Grok and Perplexity hover.
Mix them freely with anime characters, e.g. `["claude", "gemini", "25"]`.

### Memes

Ten famous animal memes are built in as original pixel art, drawn from scratch for this
extension and working offline. Each one has a signature move it plays now and then, and
whenever you click it, along with its own lines:

| Meme | Name to use | Move |
| --- | --- | --- |
| Banana Cat | `bananacat` | cries (more in the rain) |
| Huh Cat | `huhcat` | "HUH?" |
| Spinning Cat | `spincat` | spins |
| Chipi Cat | `chipicat` | dances on the spot |
| Floppa | `floppa` | stares you down |
| Dancing Raccoon | `raccoon` | spins to its song |
| Sad Hamster | `hamster` | cries, with violin |
| Baby Hippo | `hippo` | chomps |
| Shiba | `shiba` | side-eye, "such weather" |
| Capybara | `capybara` | chills, orange on its head |

Nicknames work too: `banana cat`, `maxwell`, `big floppa`, `pedro`, `moo deng`, `doge`, `capy`.

### Custom sprites

Prefer offline custom sprites? Point `pixelWeather.companions.localFolder` to any folder containing `.gif`, `.png`, or `.webp` images — no network calls needed.

*(Anime character sprites are loaded at runtime from a community repository on GitHub and are not bundled with the extension.)*

---

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `pixelWeather.location` | `""` | City (`Pune`, `Paris, France`) or `lat,lon`. Empty = auto-detect |
| `pixelWeather.savedLocations` | `[]` | Favorite `{ label, query }` locations for quick switching |
| `pixelWeather.units` | `celsius` | `celsius` / `fahrenheit` |
| `pixelWeather.windUnits` | `auto` | `auto` (`mph` with `°F`, `km/h` with `°C`), `kmh`, `mph`, or `ms` |
| `pixelWeather.refreshMinutes` | `15` | Weather refresh interval (5–180 min) |
| `pixelWeather.pixelSize` | `3` | Art pixel scale (2–6) |
| `pixelWeather.sky` | `realistic` | `realistic`, `theme`, `gameboy`, `pico8`, `sakura`, or `nord` |
| `pixelWeather.biome` | `auto` | `auto`, `meadow`, `alpine`, `desert`, `coastal`, `city`, `rainforest`, `savanna`, `steppe`, `mediterranean`, `taiga`, or `tundra` |
| `pixelWeather.prop` | `auto` | `auto`, `cabin`, `tent`, or `none` |
| `pixelWeather.season` | `auto` | `auto`, `spring`, `summer`, `autumn`, or `winter` |
| `pixelWeather.motion` | `auto` | `auto` (follows OS), `full`, `reduced`, or `still` |
| `pixelWeather.showInfo` | `true` | Show temperature, condition, and location overlay |
| `pixelWeather.clock.enabled` | `false` | Show the clock dial: the sun and moon are the hand |
| `pixelWeather.clock.format` | `24h` | Clock dial labels: `24h` or `12h` |
| `pixelWeather.party.enabled` | `false` | Party mode: disco ball, club lights, dancing companions |
| `pixelWeather.statusBar` | `true` | Show current temperature in the status bar |
| `pixelWeather.alerts.enabled` | `false` | Gentle heads-up alerts (upcoming rain/snow, high UV, poor AQI, Kp ≥ 5 aurora) |
| `pixelWeather.sound.enabled` | `false` | Procedural Web Audio ambient soundscape |
| `pixelWeather.sound.volume` | `0.35` | Ambient audio volume (0–1) |
| `pixelWeather.forceWeather` | `auto` | Pin a specific weather type |
| `pixelWeather.forceTime` | `auto` | Pin a specific time of day |
| `pixelWeather.companions.enabled` | `false` | Show companions in the scene |
| `pixelWeather.companions.fight` | `false` | Fight mode: companions battle with HP bars, moves and weapons |
| `pixelWeather.companions.respawnSeconds` | `15` | Fight mode: wait before the next round (a Skip button starts it at once) |
| `pixelWeather.companions.fightLanguage` | `english` | Fight HUD language: `english`, `hindi`, `marathi`, or `sanskrit` |
| `pixelWeather.companions.names` | `["25"]` | Up to 6 companion names or numbers |
| `pixelWeather.companions.altColors` | `false` | Use alternate color variants |
| `pixelWeather.companions.size` | `1` | Sprite scale (0.5–3) |
| `pixelWeather.companions.localFolder` | `""` | Optional local folder for offline custom `.gif`/`.png`/`.webp` sprites |

---

## Privacy

- **Auto-detect** sends one request to `ipapi.co` (fallback: `ipwho.is` or `geojs.io`) and caches it for 3 hours. Skipped completely if `pixelWeather.location` is set.
- **Weather, forecast, UV, air quality, and geocoding** use `open-meteo.com`.
- **Auto biome**: elevation samples around the location and its past climate come from `open-meteo.com`, at most once every six months per place.
- **Aurora**: only above 45° latitude, the live Kp index is read from NOAA (`services.swpc.noaa.gov`).
- **Ambient audio**: synthesized locally via the Web Audio API — zero external requests.
- **Companions** *(only when enabled and without `localFolder`)*: names resolve once via `pokeapi.co` (cached); sprites load from `raw.githubusercontent.com`.
- No telemetry, no analytics, no tracking.

---

## Development

```sh
npm test                     # unit tests (Node 18+, zero dependencies)
python tools/build_vsix.py   # -> pixel-weather-live-<version>.vsix
code --install-extension pixel-weather-live-<version>.vsix
python tools/make_icon.py    # regenerate media/icon.png (optional)
```

Built-in companions are split into packs under `media/mascots/`, laid out like the Add a Companion
menu: `ai.js`, `memes.js` and `anime/<series>.js`. A pack holds everything about its
characters: the pixel art, aliases, menu text, how each one fights (`fighters`, read by
`battle.js`) and any signature moves (`acts`, run by `companions.js`). `media/mascots.js` merges
the packs and holds the lookup helpers; `battle.js` and `companions.js` stay generic. To add a pack, create the file, then list it in three places:
the `require` list in `media/mascots.js`, the webview script tags in `extension.js`
(before `mascots.js`) and `INCLUDE` in `tools/build_vsix.py`. The menus read each pack's
label, detail and count, so they need no change.

## Releasing

GitHub Actions handles CI and publishing:

- **CI** (every push / PR): runs unit tests and builds the `.vsix` with `vsce`.
- **Release** (on a `v*.*.*` tag): verifies the tag matches `package.json`, runs tests, creates a GitHub Release, and publishes to the VS Code Marketplace (Trusted Publishing via GitHub OIDC, or `VSCE_PAT` fallback) and Open VSX (`OVSX_PAT`).

```powershell
git tag v1.3.1
git push origin v1.3.1
```

## Legal

Optional online companion characters and sprites belong to their respective owners. No such artwork is bundled; online sprites load at runtime only when enabled. Pokémon is a trademark of Nintendo, Creatures and GAME FREAK; the series name is used only to label the menu.

The built-in AI mascots are original pixel art made for this extension, inspired by the
assistants they are named after. Claude, Gemini, Muse, ChatGPT, Copilot, Ollama, DeepSeek,
Hugging Face, Le Chat, Grok, Clippy and Perplexity are trademarks of their respective owners
(Anthropic, Google, Meta, OpenAI, GitHub and Microsoft, Ollama, DeepSeek, Hugging Face,
Mistral AI, xAI and Perplexity AI).

The built-in memes are original pixel drawings of animals made for this extension; they
do not copy any photo, video or drawing. Meme nicknames are used only so they are easy to find.

This extension is not affiliated with or endorsed by any of them.

The fight HUD's Devanagari fonts are subsets of Tiro Devanagari Hindi, Marathi and Sanskrit
by Tiro Typeworks (The Indigo Project Authors), licensed under the SIL Open Font License 1.1
(`media/fonts/OFL.txt`).
