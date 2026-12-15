# HA Kiosk

A small Android app that shows one Home Assistant dashboard full screen on a wall tablet and keeps it that way. Optionally, the tablet's front camera wakes the screen when someone walks up.

It's optional: the dashboards in this repo work in any browser. I built it for my own tablets (a Pixel Tablet running the music dashboard and a Galaxy Tab A8 in the hallway) because two things kept going wrong in Chrome:

- **The status bar came back.** A web page can only go full screen in response to a tap, so after the screen woke up or a notification arrived, Android's bar sat over the dashboard until someone touched it. HA Kiosk hides the system bars again whenever they appear.
- **Waking the screen needed a separate sensor and an automation.** With the camera option, the tablet wakes itself.

It is a free alternative to Fully Kiosk Browser for this one job. It has no other features and no libraries.

## What it does

- Shows one address full screen in a WebView, and hides the status and navigation bars again whenever Android brings them back.
- Can be the tablet's home app, so the dashboard is what boot and the home button open.
- Keeps you signed in to HA the way a browser does, and keeps retrying if Wi-Fi or HA isn't up yet (just after a power cut, for example).
- **Optional motion detection.** The front camera watches for movement a few times a second and turns the screen on when it sees some. Movement keeps the screen on; once it stops, Android's normal screen timeout turns the screen off. It compares a coarse grid of brightness values in memory. No image is saved or sent anywhere.
- **Optional voice wake.** With a dashboard that supports it (the music dashboard does), the screen wakes when the tablet's voice assistant starts listening and turns off 3 seconds after it has finished speaking its reply (or keeps going if it asks you a follow-up), even if the camera still sees movement. It stays on if someone touched the screen in the 30 seconds before the request or during it. After it turns off, motion won't wake it again until the room has been still for 10 seconds; a tap always does.
- **Optional motion reporting.** It can post to an HA webhook on motion, so automations (lights, for example) can use it too.

While motion detection is on, Android requires a permanent "Watching for motion" notification and shows its green camera-in-use dot. Both are expected.

## Install

Needs Android 11 or later.

1. Build the APK (below), or get it from someone who has, and open it on the tablet to install it. Android asks you to allow installs from that app once.
2. Open **HA Kiosk**. It asks for the dashboard address, for example `https://<your HA>/local/hallway/index.html`.
3. Sign in to HA. Use a dedicated, non-admin user for the tablet.
4. Optional: make it the home app, under *Settings → Apps → Default apps → Home app*, so it starts at boot.

For the screen to go dark when nobody is around, set the tablet's screen timeout to a minute or two, turn the screen saver off, and set the screen lock to *None*.

## Settings

Tap the top-left corner of the screen five times within three seconds. The settings are:

- **Dashboard address.**
- **Wake the screen on motion.** The first time you turn it on, Android asks for the camera and notification permissions.
- **Motion sensitivity.** Low, Medium or High. Start with Medium. Lower it if passing light or a TV wakes the screen.
- **Wake for the voice assistant, sleep after its reply.** Turning the screen off needs HA Kiosk to be a device admin (with only the "lock the screen" permission); Android asks when you turn this on. Without it the screen still wakes, and turns off on its normal timeout. Turn this off before uninstalling: Android won't remove an active device admin.
- **Report motion to Home Assistant.** A webhook address. Leave it empty to keep motion on the tablet.

## Motion in Home Assistant

To turn the webhook into a motion sensor, add this to `configuration.yaml`, choose your own webhook id, and reload template entities:

```yaml
template:
  - triggers:
      - trigger: webhook
        webhook_id: hallway-tablet-motion
        allowed_methods: [POST]
        local_only: true
    binary_sensor:
      - name: Hallway tablet motion
        device_class: motion
        state: "true"
        auto_off: 30
```

Then put `https://<your HA>/api/webhook/hallway-tablet-motion` in the tablet's settings. The tablet posts at most every 5 seconds while it sees movement, and the sensor turns off 30 seconds after the last post.

## Build

Needs JDK 17 and the Android SDK.

```sh
cd tools/ha-kiosk
./gradlew test assembleDebug
```

The APK is `app/build/outputs/apk/debug/app-debug.apk`.
