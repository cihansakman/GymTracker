# GymTracker

A cozy, mobile-first web app for logging gym workouts: exercises, sets, weight and reps, plus daily mood, progress and body measurements. Designed mainly for iPhone 16 Pro.

> **Status:** early. The first version runs locally: accounts, calendar, workout sessions and the exercise library. It is not deployed anywhere.

## Features

- **Monthly calendar:** gym days coloured by what was trained. A day can show several categories.
- **Workout sessions:** pick a mood and categories, add exercises, log sets with few taps. Sessions left open end automatically after 2 hours.
- **Exercise library:** a large searchable library where each exercise asks only for the inputs that suit it.
- **Invite-only accounts:** the admin creates single-use invitation codes.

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
