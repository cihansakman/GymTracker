# Liftimals

A cozy, mobile-first web app for logging gym workouts: exercises, sets, weight and reps, plus daily mood, progress and body measurements. Designed mainly for iPhone 16 Pro.

**Live app:** https://gym-tracker-six-zeta.vercel.app (accounts are by invitation only)

## Features

- **Monthly calendar:** gym days coloured by what was trained. A day can show several categories.
- **Workout sessions:** pick a mood and categories, add exercises, log sets with few taps. Sessions left open end automatically after 2 hours.
- **Exercise library:** a large searchable library where each exercise asks only for the inputs that suit it.
- **Beat last time:** your previous sets and a small target while you log, with a cheer when you beat them, and an optional rest timer.
- **Routines:** save a plan such as "Push Day" and start it in two taps.
- **Change of plan:** swap an exercise for a similar one when a machine is taken, and drag exercises into another order, during the workout or after it.
- **Past workouts:** log one you forgot.
- **Dashboard:** weekly goal and streak, monthly totals, estimated calories, muscle balance, recent records, and helpful reminders.
- **Paws:** points for getting stronger, compared with your own best of the last 8 weeks. Falling clearly behind it costs some, coming back returns them. They show in sessions, on the calendar and per month, with a page that explains them.
- **Month recap:** training days, moods, paws and records of a month on one page.
- **Progress:** charts and best sets for every exercise you log.
- **Body:** measurements with history, and a weight chart with your target.
- **Profile:** current phase (bulk, cut or maintain), weekly goal and favourite exercises, which come first in every list. Six colour themes, saved per account.
- **Invite-only accounts:** the admin creates single-use invitation codes and can reset passwords or remove accounts.

Planned next: see [TODO.md](TODO.md).

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, Framer Motion |
| Backend | FastAPI (async Python) |
| Database | PostgreSQL, SQLModel, psycopg 3, Alembic |
| Auth | JWT, bcrypt |
| Local setup | Docker Compose |

## Local ports

These are the defaults, configurable through `.env`:

| Service | Port |
| --- | --- |
| App | 5280 |
| API | 8280 |
| PostgreSQL | 25432 |

The API and database accept connections only from this computer. The app is also reachable from other devices on the same network.

## Run it

Requires Docker with the compose plugin.

1. Create the settings file and fill in both secrets, for example with `openssl rand -hex 32`:
   ```bash
   cp .env.example .env
   ```
2. Build and start. The database tables and exercise library are set up automatically:
   ```bash
   docker compose up -d --build
   ```
3. Create the admin account. It asks for a password:
   ```bash
   docker compose exec backend python -m scripts.create_admin you@example.com "Your Name"
   ```
4. Open http://localhost:5280 and sign in. Invite others from **Profile > Invites**.

Stop with `docker compose down`. Adding `-v` also deletes all data.

## Tests

Frontend, from `frontend/`:

```bash
npm install
npm test
```

Backend, from `backend/`, with the database running. Use a separate database whose name ends in `_test`:

```bash
docker compose exec db createdb -U gymtracker gymtracker_test
python -m venv .venv && .venv/bin/pip install -e '.[dev]'
export JWT_SECRET=$(openssl rand -hex 32)
export DATABASE_URL=postgresql+psycopg://gymtracker:<password>@localhost:25432/gymtracker_test
.venv/bin/pytest
```

## Credits

Exercise data is based on [free-exercise-db](https://github.com/yuhonas/free-exercise-db), released into the public domain.

## Deployment
The live app runs on three free plans. The browser only talks to Vercel, which forwards `/api` to Render (`frontend/vercel.json`), so no CORS setup is needed.

| Part | Service | Settings |
| --- | --- | --- |
| Database | Neon | A project in Frankfurt; copy the connection string with pooling off |
| Backend | Render web service | Root directory `backend`, runtime Docker, region Frankfurt, health check `/api/health`, variables `DATABASE_URL` and `JWT_SECRET` |
| Frontend | Vercel | Root directory `frontend`, preset Vite, no variables |

- `git push` updates both the backend and the frontend. When the backend starts it applies migrations and the exercise library, if they changed (`app/start.py`).
- Secrets live only in Render. Use a different `JWT_SECRET` than locally; changing it signs everyone out.
- Do not set `FORWARDED_ALLOW_IPS` on Render: the address header could be faked there to get around the login limit.
- The free backend sleeps after 15 minutes without use. The next visit can take up to a minute: the app opens in outline, wakes the server and only then sends changes (`frontend/src/lib/api.js`).
- Create the first admin from this folder, with the local containers running:

```bash
read -rs NEON_URL   # paste the Neon connection string, then Enter
docker compose exec -e DATABASE_URL="$NEON_URL" backend python -m scripts.create_admin you@example.com "Your Name"
unset NEON_URL
```
