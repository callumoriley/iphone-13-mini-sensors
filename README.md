# iPhone 13 mini sensors

A single static page that reads every sensor Safari on iOS lets a web page read, with live values, charts and a recorder. It has no build step and no dependencies, and nothing leaves the phone.

## What it reads

| Tab | Source | Data |
| --- | --- | --- |
| Motion | `DeviceMotionEvent` | Acceleration with and without gravity (m/s²), rotation rate (°/s), event interval, sample rate, peak g |
| Compass | `DeviceOrientationEvent` | α/β/γ Euler angles, `webkitCompassHeading` and its accuracy, tilt from flat; compass dial and bubble level |
| GPS | Geolocation API | Latitude/longitude, horizontal and altitude accuracy, altitude, speed, course, fix age; live track plot |
| Mic | `getUserMedia` + Web Audio | RMS and peak level (dBFS), dominant frequency and note, spectrum |
| Camera | `getUserMedia` video | Preview for every camera (wide, ultra-wide, front), lux estimate, brightness and mean colour from frames, torch and zoom when the track supports them, track settings and capabilities |
| Touch | Touch / Pointer events | Every contact: position, radius, rotation, force, touch type; max simultaneous touches |
| Info | Screen, Visual Viewport, media queries, Navigator, WebGL, Gamepad, feature checks | Display (resolution, P3, HDR, safe areas, refresh rate), device and browser details, game controller input, and which sensor APIs this browser exposes |

Some sensors are in the phone but Safari doesn't expose them, so no web page can read them: battery, ambient light sensor, proximity, barometer, raw magnetometer, network type and NFC. The API availability card shows these as ✗.

### Lux

iOS has no public API for the ambient light sensor, for web pages or for App Store apps; that's why iPhone lux-meter apps use the camera. The Camera tab estimates lux from exposure maths (shutter time, ISO, aperture and frame brightness), but only if Safari reports the track's `exposureTime` and `iso`. If it doesn't, the row reads "unavailable" and you get relative brightness only, because auto-exposure normalises frames. Open **Track settings & capabilities** to see what your Safari version reports.

### Why tabs

iOS pauses motion and orientation events while a page is scrolling, so each sensor gets a tab that fits the screen and the page never scrolls. Every enabled sensor keeps sampling, and recording, whichever tab is showing. The Info tab does scroll, so avoid scrolling it mid-recording.

## Using it

1. Open the GitHub Pages URL in Safari on the iPhone. It must be HTTPS, which Pages provides.
2. Tap **Enable all**. iOS asks for each permission in turn: Motion & Orientation, Location, Microphone, Camera. You can also enable cards one at a time.
3. **● Record** captures timestamped samples from every live sensor. Stop it, then tap **Save** to share or save the recording as JSON.
4. **Awake** keeps the screen from locking while you watch or record.

If you deny Motion & Orientation, iOS remembers the answer until Safari restarts. Swipe Safari away in the app switcher and reopen the page to be asked again. Location, camera and microphone can be reset from the **aA** menu → Website Settings.

## Publishing with GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
4. After a minute the site is live at `https://<your-user>.github.io/iphone-13-mini-sensors/`.

## Running locally

Any static file server works, for example `python -m http.server`. Sensor APIs need a secure context, though: `localhost` counts on a desktop, but a phone reaching your computer by LAN IP does not. Test on the phone through the GitHub Pages URL.

## Layout

```
index.html          page shell
css/style.css       styles
js/main.js          wiring, Enable all, recording, wake lock, render loop
js/ui.js            cards, key/value lists, formatting
js/chart.js         scrolling canvas line chart
js/recorder.js      sample recorder and JSON export
js/permissions.js   iOS permission prompts and error messages
js/sensors/*.js     one module per card
```
