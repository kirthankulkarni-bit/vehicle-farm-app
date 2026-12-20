# Supabase setup (free tier, about 15 minutes)

You need a free Supabase project. Never put the **database password** or the
**secret / service_role key** in this repository or in chat.

## 1. Create the project
1. Go to https://supabase.com and sign in with GitHub.
2. Click **New project**. Name it `pvf-vehicles`, set a database password (save it in a password manager), choose region **East US (North Virginia)**, and click **Create**.

## 2. Create the tables
1. Open **SQL Editor > New query**.
2. Paste all of `db/schema.sql` and click **Run**.
3. Do the same with `db/seed.sql`. This loads the 10 vehicles and 12 places.

## 3. Lock down sign-up and make the farm login
1. Go to **Authentication > Sign In / Providers** and turn **off** "Allow new users to sign up". This keeps strangers out.
2. Under **Email**, turn off "Confirm email". Only you create accounts, so there's nothing to confirm.
3. Go to **Authentication > Users > Add user > Create new user**. Use an email for the farm, such as your own address with `+farm` added (`yourname+farm@gmail.com`), and a strong password. Check **Auto Confirm User**.
4. Hana and the crew get that password, by text or in person. They never see the email.

## 4. Connect the app
1. Click **Connect** (or go to **Project Settings > API Keys**). Copy the **Project URL** and the **publishable key** (the older "anon public" key also works).
2. Put them in `app/config.js` along with the farm login email from step 3:
```js
supabaseUrl: "https://xxxx.supabase.co",
supabaseKey: "sb_publishable_...",
farmLoginEmail: "yourname+farm@gmail.com",
```
Both of those keys are meant to be public. The security rules in `schema.sql` make sure only the signed-in farm login can read or change data.

## 5. Check it
Open `setup-check.html` on the live site (https://kirthankulkarni-bit.github.io/vehicle-farm-app/setup-check.html)
and type the farm password. It checks the keys, the security rules, the login, the data and live updates,
and tells you exactly what to fix if something is wrong. It only reads; it changes nothing.

Then open the live app. It should ask for the farm password, and the vehicles should load. Check in a vehicle on one phone, and it should show up on another phone within a second or two.

## Free-tier notes
- A free project **pauses after 7 days with no activity**. During the season the farm uses it every day, so that's fine. Over the winter break, open the app once a week or restore it from the dashboard.
- The free tier allows 500 MB of database storage. Each check-in is well under 1 KB, so that's more than a million check-ins.
