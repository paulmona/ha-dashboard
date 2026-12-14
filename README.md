# ha-dashboard

Tablet dashboards for Home Assistant that look like purpose-built products, not grids of cards. Each lives in its own folder under `dashboards/` and shares the look, the HA connection and the sign-in from `shared/`.

| Dashboard | What it is |
|---|---|
| `dashboards/hallway` | A wall tablet: full-screen weather scenes, the time, and a few controls. Described below. |
| `dashboards/music` | A music controller, today for Sonos and Spotify: album art, playlists, search, volume, speaker grouping and one-tap moods. See [its section](#music). |

## Hallway

![Hallway dashboard showing a snowy scene, the time, temperature, radar, weather stats and a row of controls](docs/screenshots/hallway.jpg)

- **Full-screen weather scenes.** A photo for each condition (sun, cloud, rain, storm, snow, wind, cold, heat, dusk, night) with live animation on top: rain density follows the measured rain rate and leans with the wind, snow drifts, lightning flashes when strikes are detected, frost creeps in from the edges as it gets colder, and a heat shimmer appears on hot days.
- **Readable from across the hall.** The temperature is about 200 px tall and nothing on screen is smaller than 16 px.
- **A few controls that matter**, as large touch targets. Opening a garage door or unlocking a door needs a press and hold, so a brush of the screen does nothing.
- **Alerts only when they matter**: weather warnings, lightning nearby, poor air quality.
- **Guest mode** shows a Wi-Fi QR code for visitors.
- **Light.** About 30 KB of JavaScript, animation capped at 30 fps, built for a budget Android tablet.

Built with Svelte 5 and [home-assistant-js-websocket](https://github.com/home-assistant/home-assistant-js-websocket). It is served by Home Assistant itself from `/local`, so there is no extra server.

## How it signs in

The dashboard uses Home Assistant's normal login. On the first visit the tablet shows the HA login page; after that the browser keeps its own refresh token. No access token is ever written into a file, which matters because anything under `/local` is readable without logging in.

Create a dedicated, non-admin HA user for the tablet (for example `hallway`) and sign in as that user.

## Setup

1. **Install and configure**

   ```sh
   npm install
   cp dashboards/hallway/public/config.example.json dashboards/hallway/public/config.json
   ```

   Edit `dashboards/hallway/public/config.json` with your entity IDs. `config.json` is git-ignored so your house stays out of the repo.

   | Key | What it is |
   |---|---|
   | `weather.*` | Sensors for the hero and stat cards. The example uses a WeatherFlow Tempest and Environment Canada; any sensors work. |
   | `weather.forecast` | A `weather.*` entity. Its condition drives the scene when your station has no reading. |
   | `weather.sun` | `sun.sun`, used for dusk and night. |
   | `weather.alerts` | Sensors whose state is a count of active alerts. Titles are read from `alert_1`, `alert_2`... attributes. |
   | `thresholds` | When to switch to the wind, cold and heat scenes, and when to alert for air quality and lightning. |
   | `tileGroups` | The control row. Each inner list is a group, separated by a divider. Kinds: `cover`, `lock`, `light`, `toggle`, `reading`. |
   | `guest` | Text and QR image for the guest card. Set `showsGuestCard: true` on the tile that turns guest mode on. |

2. **Try it locally**: `DASH=hallway npm run dev`, then open the printed URL. Set `hassUrl` in `config.json` to your HA address when running outside HA.

3. **Deploy to Home Assistant.** Install the *Terminal & SSH* add-on with your public key, then create `.env`:

   ```sh
   HA_SSH=root@homeassistant.local
   ```

   and run `npm run deploy -- hallway`. It lands in `/config/www/hallway`. Open `http://<your HA>/local/hallway/index.html` on the tablet.

   **No SSH?** `npm run publish:cdn` pushes the build to this repo's `deploy` branch and writes `ha/<dashboard>/`: an `index.html` that loads the app from jsDelivr, and a `build.json` naming the bundle for that commit. Copy the files in `ha/hallway/` into `/config/www/hallway/` with any file editor. Later builds only change `build.json`, which is read uncached, so tablets pick up a new build on reload even though HA caches `/local/` files for a month. Set `CDN_REPO=<you>/<fork>` to publish from your own fork.

4. **Kiosk.** [Fully Kiosk Browser](https://www.fully-kiosk.com/) works well: point its start URL at the page above, and use its Home Assistant integration to turn the screen on from a presence or motion sensor.

   **Without Fully Kiosk** (the music dashboard is set up this way): open the page in Chrome and use *Add to home screen*, *Install*, so it runs full screen as an app. To wake the screen from a presence sensor, install the HA Companion app, give it the *Modify system settings* permission, and have an automation send it notification commands: `command_screen_on` to wake it, and `command_screen_off_timeout` (milliseconds) to keep it on while the room is occupied and let it sleep when it empties.

## Previewing scenes

Add `?scene=` to the URL to see a scene regardless of the weather: `sun-day`, `cloudy-day`, `dusk`, `clear-night`, `cloudy-night`, `rain`, `storm`, `snow`, `wind`, `cold`, `heat`.

Add `?demo` to see the whole layout with made-up weather and no Home Assistant (combine with `&scene=` to try other scenes). The screenshot above is `?demo`.

## Your own photos

Drop a JPEG named after the scene into `dashboards/hallway/public/backgrounds/` (for example `rain.jpg`, 1920 px wide, landscape). Anything missing falls back to a gradient. The bundled photos are from Unsplash under the [Unsplash License](https://unsplash.com/license); see `dashboards/hallway/public/backgrounds/CREDITS.md`.

## Music

![Music dashboard: sidebar with search, mood buttons and playlists; album art, track title, transport and shuffle buttons, and a volume slider](docs/screenshots/music.jpg)

A screen a guest understands at a glance: what's playing, big play and skip buttons, a volume slider, two mood buttons, Spotify search, and your playlists down the side. The sidebar collapses to a strip of covers, like Spotify's tablet app. The background is the blurred cover of what's playing. Playlists and moods start shuffled; the shuffle button turns it off.

It talks only to Home Assistant, so other players and services can be added later. Today it works with:

- **Sonos** (HA's built-in integration): the speakers, grouping and volume. Link Spotify in the Sonos app.
- **Spotify** (HA's built-in integration): your playlists, read from the Spotify library in the Sonos media browser. The Sonos plays straight from Spotify, so no audio passes through HA.
- **[SpotifyPlus](https://github.com/thlucas1/homeassistantcomponent_spotifyplus)** (HACS, optional): Spotify search. HA's own Spotify integration can't search, so without SpotifyPlus the search button is hidden.

```sh
cp dashboards/music/public/config.example.json dashboards/music/public/config.json
```

| Key | What it is |
|---|---|
| `rooms` | Sonos `media_player` entities. The first is the room the tablet is in and always plays; the others can be added from the speaker button. |
| `presets` | The mood buttons. Each plays a Spotify URI (`spotify:playlist:<id>`, from Share, Copy link in Spotify) at a set `volume`. `allRooms: true` groups every room first. Icons: `dinner`, `party`. |
| `playlists` | Playlist URIs to show, in order. Empty shows all your Spotify playlists. |
| `search` | A [SpotifyPlus](https://github.com/thlucas1/homeassistantcomponent_spotifyplus) `media_player`. Turns on Spotify search (artists, songs, albums, playlists); leave it out to hide search. |
| `assist` | Optional: `{ "entity": "assist_satellite.<name>", "name": "Sunday" }`. A voice assistant running on the tablet (for example [Ava](https://github.com/brownard/Ava), which shows up in HA as an ESPHome voice satellite). While it listens, thinks or talks, an overlay says so; taps still reach the music controls underneath. |
| `maxVolume` | Top of the slider, 0 to 1. Keeps a guest from maxing out the speakers. |

`DASH=music npm run dev` to try it; add `?demo` (or `?demo=collapsed`, `rooms`, `search`, `idle`, `listening`, `processing`, `responding`) to see the layout with made-up music and no HA. The screenshot above is `?demo`. Deploy with `npm run deploy -- music`, then open `/local/music/index.html`.

It ships a web app manifest, so Chrome on Android can install it as a full-screen app (*Add to home screen*, *Install*). If Android brings the status bar back, for example after a remote screen wake, the next tap returns it to full screen.

## Android kiosk app

`android/` is a tiny Android app (no libraries, Android 11+) that shows one dashboard full screen and keeps it that way: whenever Android brings the status or navigation bar back, after a screen wake or a notification, it hides them again. A web page can't, because browsers only allow full screen in response to a tap. It's a free alternative to Fully Kiosk for this one job.

- On first launch it asks for the dashboard address, for example `https://<your HA>/local/music/index.html`. Five quick taps in the top-left corner change it.
- It can be the tablet's home app (Settings, Apps, Default apps, Home app), so boot and the home button open the dashboard.
- Optional motion detection: the front camera wakes the screen when someone walks up, and can post to an HA webhook so automations see it too. Frames are compared in memory at a few per second and never kept. Android requires a permanent "watching for motion" notification and shows its camera-in-use dot while it's on.
- It retries if the network or HA isn't up yet, and keeps you signed in to HA like a browser does.

Build with the Android SDK and JDK 17: `cd android && ./gradlew assembleDebug`, then sideload `app/build/outputs/apk/debug/app-debug.apk`. Screen on and off is still the HA Companion app's job (see Kiosk above).

## Development

```sh
npm test        # scene, alert and music logic
npm run check   # type check
npm run build   # every dashboard, or: npm run build -- music
```

## License

MIT
