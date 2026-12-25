# Gym Tracker

A mobile-first workout logger built with React, TypeScript, Vite, and CSS.
Start a workout, add exercises, and log each set with weight, reps, and lb or kg.
Choose **Cardio** as the activity type to log minutes and optional distance in
km or mi. Save the activity before finishing. Its details appear in Home and
Calendar alongside any strength sets.
Select **Edit** on a logged set to correct it. Choose **Remove exercise** to
delete an exercise and all its sets from the current workout. Refreshing resumes
an unfinished workout, and finishing it displays the last completed workout.

Use **Home** to start or resume a workout and see the latest summary. **Workout**
opens the logger. **Calendar** marks days with completed workouts. Browse months
and select a day to see every workout completed on that date, using the
browser's local time.

Choose **Edit workout** on a completed workout in Home or Calendar. Save
changes using the exercise controls, then select **Done editing**. The workout
keeps its original completion date.

Use the top-right controls to switch between dark and light mode and between
English and French. The browser saves both preferences. Exercise names stay as entered.

Choose **Delete workout** on a completed workout in **Home** or **Calendar**,
or **Discard workout** in the active session. Confirming permanently removes
that workout and its logged sets.

The browser keeps a local copy of workouts for the current site and browser
profile. Signed-in users can sync that copy to their account. Clearing site
data removes the local copy, including changes that have yet to sync.

## Private workout sync

The hosted app requires an account to open the workout logger and history.
Choose **Continue with Google** or sign in with email and password. If you
create an email account, confirm your email when prompted. A local development
server with no Supabase configuration can still use browser-only storage.

The app checks for cloud history when you sign in. Choose **Sync workouts**
after editing to upload your changes, and on another device to pull them.
If another device changed the same history, sync reports a conflict and keeps
your edits in this browser. Sync before editing on a second device.

For a new Supabase project, apply the SQL migration in `supabase/migrations`
to create the workout history table and its account ownership policies.
Copy `.env.example` to `.env` and enter your Supabase project URL and
publishable key. For hosted use, set the Supabase Auth Site URL to the app's
public URL so confirmation links return there. Supabase's built-in mail
service is limited to project team addresses. Use a custom SMTP provider if
other addresses need to register.

Google sign-in uses the same Supabase accounts and workout storage. In Google
Auth Platform, create a **Web application** OAuth client. Add the public app
origin under **Authorized JavaScript origins** and the callback URL shown in
Supabase **Authentication → Sign In / Providers → Google** under **Authorized
redirect URIs**. Enable Google in Supabase with the client ID and secret. Keep
the secret in Supabase. Under **URL Configuration**, allow the app's root URL
and any localhost URL you use for testing.

## Run locally

Use Node.js 24 LTS and npm, then run:

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. To try the app on a phone on the same network,
run `npm run dev -- --host` and open the network URL shown by Vite.

## Verify

```sh
npm run typecheck
npm test
npm run build
```

The storage test saves a set, recreates the workout store against the same
in-memory storage adapter, edits the set, and checks the finished workout.

To verify in the browser, start a workout, add an exercise, and log a set.
Refresh the page and check that the set is still there. Edit the weight, reps,
or unit, save the change, and finish the workout. Check that **Last workout**
shows the edited set and remains visible after another refresh.

The production build is written to `dist/`. Run `npm run preview` to serve it locally.

