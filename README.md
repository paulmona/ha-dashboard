# ha-dashboard

A wall tablet dashboard for Home Assistant that looks like a purpose-built product, not a grid of cards.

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
   cp public/config.example.json public/config.json
   ```

   Edit `public/config.json` with your entity IDs. `config.json` is git-ignored so your house stays out of the repo.

   | Key | What it is |
   |---|---|
   | `weather.*` | Sensors for the hero and stat cards. The example uses a WeatherFlow Tempest and Environment Canada; any sensors work. |
   | `weather.forecast` | A `weather.*` entity. Its condition drives the scene when your station has no reading. |
   | `weather.sun` | `sun.sun`, used for dusk and night. |
   | `weather.alerts` | Sensors whose state is a count of active alerts. Titles are read from `alert_1`, `alert_2`... attributes. |
   | `thresholds` | When to switch to the wind, cold and heat scenes, and when to alert for air quality and lightning. |
   | `tileGroups` | The control row. Each inner list is a group, separated by a divider. Kinds: `cover`, `lock`, `light`, `toggle`, `reading`. |
   | `guest` | Text and QR image for the guest card. Set `showsGuestCard: true` on the tile that turns guest mode on. |

2. **Try it locally**: `npm run dev`, then open the printed URL. Set `hassUrl` in `config.json` to your HA address when running outside HA.

3. **Deploy to Home Assistant.** Install the *Terminal & SSH* add-on with your public key, then create `.env`:

   ```sh
   HA_SSH=root@homeassistant.local
   HA_PATH=/config/www/hallway
   ```

   and run `npm run deploy`. Open `http://<your HA>/local/hallway/index.html` on the tablet.

   **No SSH?** `npm run publish:cdn` pushes the build to this repo's `deploy` branch and writes `ha/index.html`, which loads the app from jsDelivr pinned to that commit. Copy `ha/index.html` and `ha/config.json` into `/config/www/hallway/` with any file editor. Set `CDN_REPO=<you>/<fork>` to publish from your own fork.

4. **Kiosk.** [Fully Kiosk Browser](https://www.fully-kiosk.com/) works well: point its start URL at the page above, and use its Home Assistant integration to turn the screen on from a presence or motion sensor.

## Previewing scenes

Add `?scene=` to the URL to see a scene regardless of the weather: `sun-day`, `cloudy-day`, `dusk`, `clear-night`, `cloudy-night`, `rain`, `storm`, `snow`, `wind`, `cold`, `heat`.

## Your own photos

Drop a JPEG named after the scene into `public/backgrounds/` (for example `rain.jpg`, 1920 px wide, landscape). Anything missing falls back to a gradient. The bundled photos are from Unsplash under the [Unsplash License](https://unsplash.com/license); see `public/backgrounds/CREDITS.md`.

## Development

```sh
npm test        # scene and alert logic
npm run check   # type check
npm run build
```

## License

MIT
