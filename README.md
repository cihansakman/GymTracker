# GymTracker

A cozy, mobile-first web app for logging gym workouts: exercises, sets, weight and reps, plus daily mood, progress and body measurements. Designed mainly for iPhone 16 Pro.

> **Status:** planning. Application code comes next.

## Planned features

- **Monthly calendar:** gym days coloured by what was trained. A day can show several categories.
- **Workout sessions:** pick a mood and categories, add exercises, log sets with few taps. Sessions left open end automatically after 2 hours.
- **Exercise library:** a large searchable library where each exercise asks only for the inputs that suit it.
- **Progress:** history, personal records, volume and weight progression.
- **Body measurements:** weight and measurements, with history.
- **Invite-only accounts:** the admin creates single-use invitation codes.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, Framer Motion |
| Backend | FastAPI (async Python) |
| Database | PostgreSQL, SQLModel, psycopg 3, Alembic |
| Auth | JWT, bcrypt |
| Local setup | Docker Compose |

## Local ports

These are the planned defaults, configurable through `.env`:

| Service | Port |
| --- | --- |
| App | 5280 |
| API | 8280 |
| PostgreSQL | 25432 |

Setup and test instructions will be added with the first runnable version.
