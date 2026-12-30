# Changelog

## 1.7.0

- **Breaking:** Renamed **pets / anime pets** to **Companions** throughout the extension:
  - File `media/pets.js` → `media/companions.js`
  - Settings `pixelWeather.pets.*` → `pixelWeather.companions.*`
  - Commands `pixelWeather.addCompanion`, `pixelWeather.removeCompanion`, `pixelWeather.toggleCompanions`, and **Toggle Companion Fight Mode**
  - State keys (`pixelWeather.companionIds`, `pixelWeather.companionCatalogue`), globals (`PW_COMPANIONS`), DOM/CSS classes, documentation, and tests.
  - **Anime** remains as a category under **Add a Companion…**.

## 1.6.3

- Enhanced all 13 **One Piece** built-in characters (`media/mascots/anime/onepiece.js`)
  with richer shading, layered hair highlights, expressive eyes with glints, chin shadows,
  updated outfits/props (all three Zoro katanas, Ace's red beads fixed cleanly off the
  chin, Log Pose bracelets, suit lapels, woven straw hat), and unique Frame 2 effects.
- Internal refactor: built-in mascot packs now live modularly under `media/mascots/`
  with their own fighters and signature moves.

## 1.6.2

- Fixed hats, scarves, ponchos and held items changing size and jumping when a pet's
  animation frame adds effects around its head, such as Zenitsu's lightning. Accessories
  now keep one size and position across frames.

## 1.6.1

- Added **Anime › One Piece** under **Add a Pet…** with 13 built-in offline characters: all
  ten Straw Hats (Luffy, Zoro, Nami, Usopp, Sanji, Chopper, Robin, Franky, Brook, Jinbe)
  plus Ace, Shanks and Law, each with its own fight moves.

## 1.6.0

- Redesigned all 12 built-in AI agent mascots (`Claude`, `Gemini`, `Muse`, `ChatGPT`,
  `Copilot`, `Ollama`, `DeepSeek`, `Hugging Face`, `Le Chat`, `Grok`, `Clippy`, and
  `Perplexity`) at higher resolution (`16–22px`) with unified hue-tinted dark outlines,
  shading, specular highlights, and custom 2-frame animations.
- Added **Anime › Demon Slayer** under **Add a Pet…** with 17 built-in offline `28×32`
  characters — Tanjiro, Nezuko, Zenitsu, Inosuke, Kanao, Genya, all 9 Hashira (Giyu,
  Rengoku, Shinobu, Tengen, Mitsuri, Obanai, Sanemi, Muichiro, Gyomei), Muzan, and Akaza —
  complete with 2-frame animations, aliases, and custom Breathing / Blood Demon Art moves
  for Fight Mode.

## 1.5.9

- Party mode (**Toggle Party Mode** in the view menu, `pixelWeather.party.enabled`): a
  disco ball drops in, the scene dims like a club, coloured beams and floor spots sweep on
  a 120 BPM beat with mirror reflections drifting across, and the pets gather under the
  ball to dance, glowing in the club lights. Click the ball to spin it.
- With ambient sound on, a club beat plays in time with the lights. Fight mode pauses
  during the party. Colours change at most twice a second, with calmer lights and dancing
  under reduced motion.

## 1.5.8

- **Add a Pet…** now groups characters by series: **Anime › Pokémon**, beside AI agents and
  Memes. The series step leaves room for more anime later.

## 1.5.7

- Optional clock dial (**Toggle Clock Dial** in the view menu, `pixelWeather.clock.enabled`):
  hour marks run along the top and side borders, and the sun is the hand from sunrise to
  sunset, the moon from sunset to sunrise on the same arc, with its real phase. Each half
  follows the real length of the day, and sunrise and sunset are marked at the ends.
- `pixelWeather.clock.format`: 24-hour labels, or 12-hour labels with twelve hours for the
  sun and twelve for the moon.

## 1.5.6

- New pet category, **Memes**, in **Add a Pet…**: ten famous animal memes as original pixel
  art, drawn locally and working offline. Banana Cat, Huh Cat, Spinning Cat, Chipi Cat,
  Floppa, Dancing Raccoon, Sad Hamster, Baby Hippo, Shiba and Capybara.
- Each meme has a signature move it plays now and then and when clicked (crying, "HUH?",
  spinning, dancing, chomping, side-eye, chilling) and its own lines. Banana Cat cries more
  in the rain, and Shiba has opinions about the weather.
- Memes join fight mode with their own moves, such as Banana Peel, HUH?!, Spin Attack,
  Sad Violin and Hippo Chomp.

## 1.5.5

- A richer city, day and night. The mountains behind it are now a hazy far skyline, and the
  towers vary: concrete, sandstone, brick, dark steel and glass, with setbacks, spires,
  slanted roofs, water tanks, rooftop units and antennas.
- By day, glass reflects the sky and each tower has a sunlit side. From golden hour (or on a
  dark stormy day) windows light up one by one, with the odd flickering TV, and at night a
  warm city glow sits over the skyline, stronger under cloud, and hides most of the stars.
- A street runs in front: pavement, a two-lane road with traffic, and street lamps that
  light up at night. Headlights, tail-lights and lamps reflect on a wet road; aviation
  lights blink on spires and antennas; snow settles on the rooftops.
- Click a building to switch its lights on or off.

## 1.5.4

- Fight HUD in Devanagari, Hinglish style (`pixelWeather.pets.fightLanguage`, default
  English): the English words of the round banners, "FIGHT!", "K.O.", the winner, damage
  words, the countdown and the Skip button, spelled out in Hindi, Marathi or Sanskrit
  orthography (राउंड / राऊंड / राउण्ड्) with Devanagari digits. Each option uses its own
  bundled Tiro Devanagari font (Hindi, Marathi or Sanskrit cut), loaded only when selected.
  Switch it with the **अ/A** button on the fight HUD or **Fight Language…** in the view menu.

## 1.5.3

- Fight mode is now cinematic. Each round has an intro with letterbox bars ("ROUND 1",
  "FIGHT!"), and the finishing blow flashes the screen, shows "K.O.!" and plays in slow
  motion before the winner celebrates under confetti.
- Hits have more weight: freeze frames on impact, sliding knockback, stronger camera shake
  across the whole scene, critical hits, dodges for faster pets, wind-ups before big moves,
  one super move per round for a pet low on HP, and an HP bar that shows the damage just taken.
- Knocked-out pets now stay down between rounds. A countdown with a **Skip** button shows
  how long until the next round; set the wait with `pixelWeather.pets.respawnSeconds`
  (default 15 seconds).

## 1.5.2

- The `auto` biome is now measured from the real location instead of guessed from
  latitude: terrain height and relief, distance to the sea, five years of temperature and
  rain (Köppen aridity), and the place's population. Hover the place name, or open
  **Preview a Biome…**, to see why a biome was chosen. Cached for six months per location;
  the old latitude guess is kept as the offline fallback.
- Six new biomes, chosen by Köppen climate class: rainforest (jungle canopy and palms),
  savanna (golden grass, acacias, flat-topped hills), steppe (open dry grassland), mediterranean
  (cypress and olive trees on sun-dried hills), taiga (dense pine forest) and tundra (treeless
  moss plain under icy mountains). Tropical coasts get palm trees. Pets feel the cold sooner in
  the taiga and tundra, and seek acacia shade on a hot savanna.

## 1.5.1

- Fight mode (`pixelWeather.pets.fight`, **Toggle Pet Fight Mode**): with two or more pets
  they battle with HP bars. Anime characters use moves from their own types with their base
  stats and type matchups; AI agents fight with weapons (sword, laser gun, blaster, hammer,
  bow, boxing gloves and more). The weather boosts or weakens moves, and fog makes attacks
  miss. The winner celebrates and the next round starts after a short break.
- **Add a Pet…** now asks for a category first (AI agents or anime characters), then shows
  the names in it, including the full list of 1,025 characters, searchable by name or number.
- Character lookups now also store types and base stats; older saved pets are updated
  automatically the next time they load online.

## 1.5.0

- Pets act on the weather and the biome: they shelter from storms in the cabin or tent (or
  under a tree), jump in puddles, slide on ice, lean into strong wind, rest in cactus shade
  in desert heat, wade at the shore on hot coastal days, stop to look at rainbows, walk
  faster in the city and feel the cold sooner in the mountains.
- Pet accessories drawn in pixel art: umbrellas (blown inside out by strong gusts), raincoat
  and sou'wester, hard hat for hail, beanie and scarf, sun hat, lantern, and a nightcap for
  sleeping pets. They replace the emoji weather badges.
- Pets now stand on the ground: sprites with transparent margins no longer float.

## 1.4.1

- AI mascots redrawn to look more like the assistants they are named after: Gemini's
  four-point sparkle, Meta AI's gradient ring for Muse, the OpenAI knot for ChatGPT, the
  GitHub Copilot goggles, Ollama's front-facing llama, DeepSeek's whale with its raised tail,
  Hugging Face's hands, Le Chat in Mistral's colour bands, and Grok's slash through a ring.
- Dark mascots (ChatGPT, Copilot) get a soft light edge so they stay visible at night and
  against city buildings.

## 1.4.0

- Built-in AI mascot pets: Claude, Gemini, Muse, ChatGPT, Copilot, Ollama, DeepSeek,
  Hugging Face, Le Chat, Grok, Clippy and Perplexity, as original animated pixel art drawn
  by the extension (no network, works offline). Add them by name in `pixelWeather.pets.names`
  or with **Add a Pet…**, which now offers a picker.

## 1.3.1

- Visual polish: organic shimmering coastal wave ripples, evergreen snow-capped alpine pines in winter, and cleaner retro palette quantization.
- Updated Marketplace/GitHub README and replaced legacy screenshots with crisp v1.3.x PNGs covering biomes, weather states, and retro palettes.

## 1.3.0

- Location-aware biomes (`pixelWeather.biome`): `meadow`, `alpine`, `desert`, `coastal` (with animated water & shimmering sun/moon reflections), and `city` (skyline with warm glowing windows at night).
- Cozy foreground props (`pixelWeather.prop`): `cabin` with lit window and wind-blown chimney smoke, or `tent` with flickering campfire (clickable!).
- Micro-effects: fireflies on calm warm nights, rain puddles with ripples (and icy sheen in freezing conditions), heat shimmer on hot sunny days, and annual meteor shower peaks in `astro.js`.
- Retro colour palettes in `pixelWeather.sky`: `gameboy`, `pico8`, `sakura`, and `nord` with 2×2 Bayer dithering.
- Optional procedural Web Audio ambient soundscape (`pixelWeather.sound.*` + title bar toggle).
- Deeper anime pet interactions: greetings, huddling in storms/cold, hopping together during auroras, chasing fireflies/leaves, weather badges, and offline custom sprite folder (`pixelWeather.pets.localFolder`).
- Saved/favorite locations switcher, opt-in heads-up alerts (`pixelWeather.alerts.enabled`), pinnable details panel with pixel temperature/precipitation sparkline, configurable wind units (`pixelWeather.windUnits`), pressure/visibility details, time-of-day preview command, and PNG snapshot export.

## 1.2.1

- Pets are now called anime pets. Their settings moved to `pixelWeather.pets.*`
  (`enabled`, `names`, `altColors`, `size`) and the commands to Add an Anime Pet, Remove an
  Anime Pet and Toggle Anime Pets. If you had changed the pet settings, set them again.

## 1.2.0

- Northern lights now follow the live Kp index: stronger storms make taller, brighter
  curtains, a second band and red tops. New `aurora-storm` preview next to `aurora`.
- Interactive scene: drag to blow rain, snow and hail away, push clouds, clear fog and sweep
  snow off the ground; click trees, clouds, the sun, the moon, the ground and the sky.
- Anime pets (`pixelWeather.pets.*`): up to six animated pixel pets that react to the
  weather and can be clicked and carried. New commands: Add an Anime Pet, Remove an Anime
  Pet, Toggle Anime Pets.
- Double-clicking the scene no longer refreshes it; use the ⟳ button.

## 1.1.0

- Forecast on hover: the next 6 hours and the next 3 days, with small pixel icons.
- UV index and air quality in the details.
- Rainbows when the sun comes out after rain.
- Northern and southern lights at high latitudes, using NOAA's live Kp index.
- Seasons: spring blossoms and flowers, autumn colours, bare winter trees (`pixelWeather.season`).
- Trees that sway with the wind, and wind streaks in strong gusts.
- The moon now rises and sets at its real times and sits where it really is in the sky;
  moonrise, moonset and phase are shown in the details.
- Offline mode: the last weather stays on screen, tagged with its age, with automatic retries.
- `pixelWeather.motion`: reduced or still animation; follows the OS reduce-motion setting.
- Auto-detected locations are marked "(approx.)"; the IP lookup is cached for 3 hours.
- Previews for `rainbow` and `aurora`.
- Unit tests, CI, and a release workflow that publishes to the Marketplace and Open VSX.

## 1.0.1

- Fix: the Move Scene commands failed with "There is no view currently focused".

## 1.0.0

- First release: a pixel-art scene driven by real Open-Meteo weather, with a day/night
  cycle, moon phases, rain, snow, hail, thunder, fog, wind and snow build-up, a status-bar
  temperature, and commands to move the view.
