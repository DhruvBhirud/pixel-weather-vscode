# Changelog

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
