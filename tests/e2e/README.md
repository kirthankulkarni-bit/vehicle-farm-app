# End-to-end test (optional, runs on your computer)

Tests the real app, the real `supabase-js` library, the real database schema and its
security rules, using two simulated phones. It stands in for Supabase with plain Postgres,
PostgREST (the same REST server Supabase uses) and `gateway.js` (a tiny fake sign-in server).
Live updates (realtime) are not part of it.

Needs: Postgres 16, PostgREST 12 (`postgrest` binary), Node 22, and Playwright with Chrome.

```
createdb t3
cat tests/e2e/supabase-shim.sql db/schema.sql db/seed.sql | psql -d t3   # adjust host/port in postgrest.conf
postgrest tests/e2e/postgrest.conf &
node tests/e2e/gateway.js &
(cd app && python3 -m http.server 8765 &)
PW=$(npm root -g)/playwright node tests/e2e/two-phones.js
```
The farm password in this test is `right`, and the login email is `farm@example.com`.
