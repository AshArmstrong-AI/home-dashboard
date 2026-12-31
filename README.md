# Home dashboard

A dark tablet and wall-screen app for Home Assistant: Home, Lights (by room, with brightness), Media (power, play, volume, input), Bins, Calendar, Energy and Tariff (Octopus), Solar forecast, Weather, System (AdGuard switches). Battery appears by itself when a Sigenergy integration is added.

- Python 3 standard library only. The Home Assistant token stays on the dashboard server; browsers never see it.
- Devices are found automatically: lights grouped by Home Assistant area, media players, rubbish and recycling day date boxes, Octopus Energy and Forecast.Solar sensors, calendars, AdGuard switches. Nothing personal is kept in this repository.
- Landscape screens get the sidebar layout. Portrait screens get a big clock and the pages along the bottom; screens 900px wide or more (the 32-inch wall screen) are scaled up 1.5x.

## Install (inside a Debian container, as root)

```
curl -fsSL https://raw.githubusercontent.com/AshArmstrong-AI/home-dashboard/main/install.sh | bash -s AshArmstrong-AI
```

Then open `http://<address>/` and paste a Home Assistant long-lived access token.

House pictures for the Home page are added at `http://<address>/house` and kept in `/var/lib/homedash/house` (never in this repo).

## Updates

Checks GitHub at about 3:20am and installs a new commit, with the same health check and automatic rollback as the timetable. Update now: `pct exec 105 -- /usr/local/bin/homedash-update`. Settings and token live in `/var/lib/homedash/config.json` and are never touched by updates.

## Notes

- **Live updates:** changes are pushed by Home Assistant (`/api/stream`, needs a token from an admin user). Without that it checks every 2 seconds.
- **Lights** are always the individual bulbs. Light groups, such as Hue rooms, are never used to decide what is on. The exception is a light group made in Home Assistant with "Hide members" on: that shows as one light, for a pair that always goes on together.
- **Cameras** appear by themselves from `camera.*` entities. Entities whose names differ only by the view (Live view, Stream, Snapshot, Fluent and so on) are one camera, and `camera.test` is left out. If a camera has a "Take snapshot" button, a button asks for a new still (never by itself, to save the battery). Live view is WebRTC, set up through this server, and stops after 3 minutes.
- **House pictures** (`/house`) stay in the data folder. The browser cuts the house out of the midday picture, so all three need the same framing.
- **Lit windows**: the browser finds the windows by comparing the night and peak pictures. Match each one to a room from the Energy or System page and it glows when that room's lights are on, softer when dimmed. Every indoor Home Assistant area is offered; one without smart lights stays dark, or lights up with its TV if it has one. The matches are saved in the data folder (never in this repo).
- **The house in 3D:** with the [Home 3D](https://github.com/amluto-solutions/home-3d) integration in Home Assistant and a house drawn in it, a tap on the house on Home opens it. The plan is fetched by this server and kept in memory only (never in this repo); its program files are passed on from Home Assistant. Screens need no sign-in, can switch what the house shows (lights, media, heating) and nothing else, and cannot change the plan.
- **Home** is a summary: the house, what is lit, figures and bins, the next few hours of weather (tap for the full forecast), the timetable step, TV, front door, calendar and shopping. **Devices** has every light, the air fryer, and heating, plugs, fans and dehumidifiers once there are any. **Gaming** has the console and darts. System opens from the cog, which turns red when Home Assistant is not connected.
- **Pages:** each page opens with a picture of its own and one plain sentence (`pageTop`). Devices has one bar per room with its lights underneath; Calendar has a week strip that jumps to a day.
- **Phones:** a narrow phone gets four pages along the bottom and the rest under More; a folding phone open (nearly square) gets a slim side rail and two columns. The back gesture goes Home first. Unfolding keeps the page you were on.
- **Saved camera pictures:** a still taken for movement or the doorbell is saved in the data folder (`camera_pics`) for 7 days, or until you unmark it if you press Keep. If Home Assistant hasn't asked the camera for one within 30 seconds, the dashboard does. If a Home Assistant automation records each movement to `/media/doorbell/clip_00` to `clip_19` (`.jpg` and `.mp4`, numbered by the time of the movement: Unix seconds // 120 % 20), those are copied here and used instead. They never leave this server unless someone presses Save.
- **Overnight clock:** a large portrait screen (900px wide or more) dims to a clock between the hours set on the System page (22:00 to 06:00 at first), after 2 minutes without a touch. A touch or the doorbell wakes it. Phones and laptops never dim.
- **Shopping list:** the Alexa shopping list (from the Alexa Devices or Alexa Media Player integration), or Home Assistant's own list if there is none. Tick an item to complete it; it stays for 8 seconds in case of a slip.
- **Bedtime power check:** the overnight clock shows what the house is using. If that is well above usual, it adds the usual figure, which is set on the System page (0 works it out: the quietest hour between midnight and 5am, taking the middle night of the last two weeks). It uses Sigenergy's house load once that is there, else the smart meter.
- **Fonts:** Inter and Space Grotesk (SIL Open Font License), in `static/fonts`.
