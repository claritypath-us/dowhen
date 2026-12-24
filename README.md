# DOWHEN

Tick your hobbies and chores. A week calendar shades when each is ideal at your
place, with its icon. Open a day for the hour-by-hour schedule, tap an hour, and add
it to your Google, Microsoft or Yahoo calendar.

```bash
npm install
npm run dev     # http://localhost:5173
npm test
npm run check
npm run build
```

## Activities

The built-in ones are in [`src/activities.yml`](src/activities.yml): for each, the
ideal range and hard limit of temperature, rain, clouds, wind, moonlight, target
height and so on. The top of the file explains the format.

In the app, **Create your own** adds an activity, and the pencil changes any built-in
one, as a form or as YAML in the same format. **Edit my activities as YAML** holds
them all as one text. They are saved in that browser only; **Download** and **Import**
move activities, ticks and place in a YAML file. Importing adds to what is there.

An hour's score is the weighted average of its conditions (must 3, matters 2, nice
1), but never above its weakest "must". From 70 of 100 it is shaded
(`ideal_from` in `src/config.yml`).

## Adding to a calendar

No sign-in is needed. The app opens the new-event page of Google, Outlook.com or
Yahoo with the event filled in, and the person presses Save there. The addresses are
under `calendars` in `src/config.yml`.

## Google sign-in (optional)

Off by default. It adds events to Google Calendar without the extra page. To turn it on:

1. In [Google Cloud Console](https://console.cloud.google.com/) create or pick a
   project and enable the **Google Calendar API**.
2. Set up the OAuth consent screen (External). Add the scope
   `https://www.googleapis.com/auth/calendar.events.owned` and, while the app is in
   testing, your own address as a test user.
3. Create an OAuth client ID of type **Web application** with these JavaScript
   origins: `http://localhost:5173`, `https://claritypath.us`,
   `https://claritypath-us.github.io`. No redirect URI is needed.
4. Put the client ID in `src/config.yml` under `google.client_id` and rebuild. It
   is public by design. There is no client secret; never add one.

Opening the app to people beyond the test users needs Google's verification,
because calendar access is a sensitive scope.

## Weather

[Open-Meteo](https://open-meteo.com/) (CC BY 4.0). The free service is for
non-commercial use; a commercial deployment needs a paid plan.
