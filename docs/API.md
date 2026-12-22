# API contract

Base path `/api`. JSON only. Auth: `Authorization: Bearer <token>`. Errors: `{"detail": "message"}` (422 uses FastAPI's list form). Timestamps are ISO 8601 with offset, dates are `YYYY-MM-DD`, weights are JSON numbers in kg. Another user's data returns 404. All routes need auth except health, signup and login.

## Shapes
```
User            {id, email, name, is_admin}
Invite          {id, code, email, created_at, used_at|null}
Category        {id, slug, name, color_hex}
Exercise        {id, name, category_id|null, tracking_type, equipment|null, primary_muscles[], secondary_muscles[], is_common}
ExerciseDetail  Exercise + {instructions[]}
Set             {id, set_number, weight_kg|null, reps|null, duration_s|null, distance_m|null, is_warmup}
SessionExercise {id, position, exercise: Exercise, sets: Set[]}
Session         {id, date, mood|null, started_at, ended_at|null, auto_end_at, notes|null, categories: Category[], exercises: SessionExercise[]}
SessionSummary  {id, date, mood|null, started_at, ended_at|null, categories: Category[], exercise_count, set_count}
```
`mood`: strong, energetic, calm, tired, sore, grumpy.

`tracking_type` decides the set fields (others must be null, otherwise 422):

| Type | Required | Optional |
| --- | --- | --- |
| weight_reps | weight_kg >= 0, reps | |
| bodyweight_reps | reps | weight_kg (+ added, - assisted) |
| duration | duration_s | weight_kg >= 0 |
| distance_duration | duration_s | distance_m |

Bounds: weight_kg -500..1500 with at most 2 decimals, reps 1..1000, duration_s 1..86400, distance_m 1..500000.

## Routes
| Route | Body / query | Returns |
| --- | --- | --- |
| GET /health | | `{status: "ok"}` |
| POST /auth/signup | `{email, name, password, invite_code}` | 201 `{access_token, token_type, user}`; 403 bad invite; 409 email taken |
| POST /auth/login | `{email, password}` | `{access_token, token_type, user}`; 401 |
| GET /auth/me | | User |
| GET /admin/invites | admin only, else 403 | Invite[] newest first |
| POST /admin/invites | `{email}` | 201 Invite; 409 if registered or already has an unused code |
| DELETE /admin/invites/{id} | unused only, else 409 | 204 |
| GET /categories | | Category[] by position |
| GET /exercises | `q, category_id, equipment, limit=50 (max 100), offset=0` | `{items: Exercise[], total}`; every word in `q` must match the name; an exact name match comes first, then common exercises, then by name. Matching ignores hyphens and spaces inside names (`pullup` finds Pull-Up). Filtering by `upper-body` also returns chest, back, shoulders and arms; `lower-body` also returns legs; `full-body` applies no category filter |
| GET /exercises/{id} | | ExerciseDetail |
| POST /exercises | `{name, category_id?, tracking_type, equipment?}` | 201 Exercise, private to the user |
| POST /sessions | `{date, mood?, category_ids: [1+]}` | 201 Session; 409 if one is open; date must be within 1 day of the server's UTC date |
| GET /sessions/active | | Session or `null` |
| GET /sessions | `from, to` (inclusive, max 62 days) | SessionSummary[] by date, started_at |
| GET /sessions/{id} | | Session |
| PATCH /sessions/{id} | any of `{mood, category_ids, notes}` | Session |
| POST /sessions/{id}/end | | Session; already ended returns it unchanged |
| DELETE /sessions/{id} | | 204 |
| POST /sessions/{id}/exercises | `{exercise_id}` | 201 SessionExercise; appended |
| DELETE /sessions/{id}/exercises/{seId} | | 204; positions close up |
| POST /sessions/{id}/exercises/{seId}/sets | set fields | 201 Set; numbered next |
| PUT /sessions/{id}/exercises/{seId}/sets/{setId} | set fields | Set |
| DELETE /sessions/{id}/exercises/{seId}/sets/{setId} | | 204; numbers close up |

## Rules
- A session open longer than 2 hours is ended with `ended_at = started_at + 2h`. This is applied whenever the user's sessions are read or written, before anything else. `auto_end_at` is always `started_at + 2h`.
- Exercises can be added only while the session is open (409 otherwise). Existing sets, and new sets on existing exercises, can still be corrected after it ends.
- Emails are lowercased. Passwords: 8 characters minimum, 72 bytes maximum.
