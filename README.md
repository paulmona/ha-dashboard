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
- **Alarm keypad.** Set `"alarm": "alarm_control_panel.house"` (an Alarmo panel, for example) and a disarm keypad covers the screen during the entry delay, with a countdown, and stays up while the alarm sounds. Alarmo checks the code, so the tablet's non-admin user is fine. Preview with `?demo&alarm=pending`.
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

   To serve a dashboard from a folder named after where it hangs, map it in `.env`: `HA_FOLDERS=music:living-room` (comma-separated `dashboard:folder` pairs). Both `deploy` and `publish:cdn` then use `/config/www/living-room` and `ha/living-room/`.

   **No SSH?** `npm run publish:cdn` pushes the build to this repo's `deploy` branch and writes `ha/<dashboard>/`: an `index.html` that loads the app from jsDelivr, and a `build.json` naming the bundle for that commit. Copy the files in `ha/hallway/` into `/config/www/hallway/` with any file editor. Later builds only change `build.json`, which is read uncached, so tablets pick up a new build on reload even though HA caches `/local/` files for a month. Set `CDN_REPO=<you>/<fork>` to publish from your own fork.

4. **Kiosk.** [HA Kiosk](tools/ha-kiosk) (in this repo) or [Fully Kiosk Browser](https://www.fully-kiosk.com/) both work. With Fully Kiosk, point its start URL at the page above, and use its Home Assistant integration to turn the screen on from a presence or motion sensor.

   **Or just Chrome:** open the page in Chrome and use *Add to home screen*, *Install*, so it runs full screen as an app. To wake the screen from a presence sensor, install the HA Companion app, give it the *Modify system settings* permission, and have an automation send it notification commands: `command_screen_on` to wake it, and `command_screen_off_timeout` (milliseconds) to keep it on while the room is occupied and let it sleep when it empties.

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
| `assist` | Optional: `{ "entity": "assist_satellite.<name>", "name": "Sunday" }`. A voice assistant running on the tablet (for example [Ava](https://github.com/brownard/Ava), which shows up in HA as an ESPHome voice satellite). While it listens, thinks or talks, an overlay says so; taps still reach the music controls underneath. Add `"agents": { "conversation.<id>": { "name": "Sunday", "color": "#7a5cff" } }` to name and colour whichever assistant answers; it is known from "Thinking…" on, because HA tells a non-admin login which conversation agent ran, not which wake word was heard. If the satellite reports its wake word (Ava's *Last Wake Word* sensor), set `"wakeWordSensor": "sensor.<name>_last_wake_word"` and a `"wakeWord"` phrase on each agent, and the overlay knows the assistant from "Listening…". |
| `assist.face` | Optional: a talking face ([Simli](https://simli.com)) for one assistant, in place of the orb: `{ "agent": "Sunday", "tokenAction": "rest_command.simli_token", "pipeline": "Sunday", "mute": "media_player.<satellite>_media_player" }`. When that assistant is called, the dashboard opens a Simli session while it thinks, fetches its spoken reply from HA and plays it through the face, lip-synced; the satellite's own speaker is muted for that reply so it isn't heard twice. That only happens once the face's sound is known to be playing: if it isn't by the time the reply starts, the satellite says the reply and the orb shows, and if it is lost mid-reply the face goes and the satellite takes over. The face finishes a little after the satellite does, so if the satellite listens for a follow-up it can hear the face: add `"micMute": "switch.<satellite>_mute_microphone"` to keep its microphone muted until the face stops talking (a microphone you muted yourself stays muted). The Simli key and face stay in HA, in a `rest_command` that returns a session token (see below). The reply audio comes from `"replySensor"`, a sensor with the satellite's latest reply URL (the [Ava fork](https://github.com/paulmona/Ava)'s *Last Reply*); without one it is read from pipeline debug, which needs the tablet signed in as an HA admin. If the face can't start, the orb shows as before. Announcements (a spoken message nobody asked for) use the satellite's own voice, not the face. To pick between faces on the tablet, add `"faces": [{ "name": "Ruby", "id": "<face id>" }, ...]`: a chip next to *Face on* in arrange mode shows the current face and taps through the list, each tablet remembering its pick. The pick goes to the token action as `face_id`; the first face is the default. |
| `sidebarTimeout` | Optional. Seconds without a touch before the open sidebar folds itself away, for example `60`. Leave out to keep it open until closed. |
| `maxVolume` | Top of the slider, 0 to 1. Keeps a guest from maxing out the speakers. |

For `assist.face`, add the token action to `configuration.yaml` and the key to `secrets.yaml` (`simli_api_key: <key>`), then reload REST commands:

```yaml
rest_command:
  simli_token:
    url: https://api.simli.ai/compose/token
    method: POST
    headers:
      x-simli-api-key: !secret simli_api_key
    content_type: application/json
    payload: '{"faceId": "{{ face_id | default(''<face id>'') }}", "maxSessionLength": 300, "maxIdleTime": 90, "handleSilence": true}'
    timeout: 15
```

The `face_id` default is the face used when the dashboard doesn't send one (no `faces` in its config).

**Alarm warning.** With `"alarm": { "entity": "alarm_control_panel.house", "face": "<Simli face id>", "tts": "tts.elevenlabs_text_to_speech", "message": "…", "caption": "…" }`, that face pops up while the alarm is pending (the entry delay) and says the message, whether or not the tablet has the voice face turned on. For another voice than the TTS entity's own, add its options, for example `"ttsOptions": { "voice": "<ElevenLabs voice id>", "model": "eleven_multilingual_v2" }`. It uses `assist.face.tokenAction`, and in HA Kiosk it wakes the screen. The live face takes several seconds to connect; to have it start at once, record it and add `"video": "./warning.mp4"` (next to `index.html`). The live face is then only the fallback. `"welcome": { "Alex": { "video": "./welcome-alex.mp4", "caption": "Welcome home, Alex" } }` plays a recorded greeting when Alex's PIN ends the entry delay; the name is the panel's `changed_by` (the Alarmo user), and anyone not listed gets none.

`DASH=music npm run dev` to try it; add `?demo` (or `?demo=collapsed`, `rooms`, `search`, `queue`, `trace`, `idle`, `listening`, `processing`, `responding`) to see the layout with made-up music and no HA. The screenshot above is `?demo`. Deploy with `npm run deploy -- music`, then open `/local/music/index.html`.

Long-press a playlist to arrange the sidebar: drag to reorder, tap the minus to hide one (a playlist that's always running, say). Each tablet remembers its own arrangement; playlists it hasn't seen yet go at the end.

*Timing* in arrange mode shows the last ten voice requests on this tablet as timelines from the pipeline run's start: HA's stages (speech to text, agent, voice, with HA's speech start and end) next to what the tablet showed (listening, thinking, speaking, the face, and when its own speaker made sound). A request where the screen said thinking before HA heard the end of speech is flagged. HA's side comes from pipeline debug, so it needs the tablet signed in as an HA admin; without it you still get the tablet's side.

It ships a web app manifest, so Chrome on Android can install it as a full-screen app (*Add to home screen*, *Install*). If Android brings the status bar back, for example after a remote screen wake, the next tap returns it to full screen.

## HA Kiosk (optional)

[`tools/ha-kiosk`](tools/ha-kiosk) is a small Android app that keeps a dashboard full screen on a wall tablet, and can use the front camera to wake the screen when someone walks up. The dashboards don't need it.

## Development

```sh
npm test        # scene, alert and music logic
npm run check   # type check
npm run build   # every dashboard, or: npm run build -- music
```

## License

MIT
