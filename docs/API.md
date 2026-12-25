# API contract

Base path `/api`. JSON only. Auth: `Authorization: Bearer <token>`. Errors: `{"detail": "message"}` (422 uses FastAPI's list form). Timestamps are ISO 8601 with offset, dates are `YYYY-MM-DD`, weights are JSON numbers in kg. Another user's data returns 404. All routes need auth except health, signup and login.

## Shapes
```
User            {id, email, name, is_admin, height_cm|null, phase|null, phase_started_on|null, target_weight_kg|null, weekly_goal, theme}
Invite          {id, code, email, created_at, used_at|null}
Category        {id, slug, name, color_hex}
Exercise        {id, name, category_id|null, tracking_type, equipment|null, primary_muscles[], secondary_muscles[], is_common, is_favorite}
ExerciseDetail  Exercise + {instructions[]}
Set             {id, set_number, weight_kg|null, reps|null, duration_s|null, distance_m|null, is_warmup}
SessionExercise {id, position, target_sets|null, exercise: Exercise, sets: Set[], previous: Previous|null, best: BestSet|null, paws, sets_mark}
Previous        {session_id, date, sets: Set[]}   // the latest earlier session with working sets of this exercise; warm-ups left out
Routine         {id, name, last_used_on|null, categories: Category[], exercises: [{exercise: Exercise, target_sets|null}]}
Session         {id, date, mood|null, started_at, ended_at|null, auto_end_at, arranged, calories|null, notes|null, categories: Category[], exercises: SessionExercise[]}
SessionSummary  {id, date, mood|null, started_at, ended_at|null, categories: Category[], exercise_count, set_count, paws}
```
`mood`: beast, strong, energetic, calm, tired, sore.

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
| GET /exercises | `q, category_id, equipment, favorites=false, limit=50 (max 100), offset=0` | `{items: Exercise[], total}`, see Exercise search |
| GET /exercises/{id} | | ExerciseDetail |
| GET /exercises/{id}/alternatives | `limit=12 (max 50)` | Exercise[] that train the same muscles, closest first |
| PUT /exercises/{id}/favorite | | 204; also when already a favourite |
| DELETE /exercises/{id}/favorite | | 204; also when it was none |
| POST /exercises | `{name, category_id?, tracking_type, equipment?}` | 201 Exercise, private to the user |
| POST /sessions | `{date, mood?, category_ids?: [1+], routine_id?}`, at least one of the last two | 201 Session; a routine fills in its exercises, and its categories unless `category_ids` is given; 409 if one is open; date must be within 1 day of the server's UTC date |
| POST /sessions/past | `{date, started_at, ended_at, mood?, category_ids?, routine_id?}` | 201 Session, already ended; also allowed while another session is open |
| GET /sessions/active | | Session or `null` |
| GET /sessions | `from, to` (inclusive, max 62 days) | SessionSummary[] by date, started_at |
| GET /sessions/{id} | | Session |
| PATCH /sessions/{id} | any of `{mood, category_ids, notes}` | Session |
| POST /sessions/{id}/end | | Session; already ended returns it unchanged |
| DELETE /sessions/{id} | | 204 |
| POST /sessions/{id}/exercises | `{exercise_id}` | 201 SessionExercise; appended, or first once the session is `arranged` |
| PUT /sessions/{id}/exercises/order | `{entry_ids}`, every SessionExercise id once | 204, and the session is `arranged`; 409 if the exercises changed meanwhile |
| PUT /sessions/{id}/exercises/{seId} | `{exercise_id, move_sets=false}` | Session; see Rules |
| DELETE /sessions/{id}/exercises/{seId} | | 204; positions close up |
| POST /sessions/{id}/exercises/{seId}/sets | set fields | 201 Set; numbered next |
| PUT /sessions/{id}/exercises/{seId}/sets/{setId} | set fields | Set |
| DELETE /sessions/{id}/exercises/{seId}/sets/{setId} | | 204; numbers close up |

## Exercise search
- **Matching:** every word in `q` must match the name, a muscle, the equipment or the category. Case, accents, hyphens and plurals do not matter, words may be joined or split (`pull ups`, `pullup`), and common abbreviations work (`db`, `rdl`, `ohp`). A word found nowhere in the library is treated as a typo of the closest known words.
- **Order:** exact name, matches in the name, favourites, common exercises, names containing the whole phrase, whole words, then by name. Without `q`: favourites, common exercises, then by name.
- **Filters:** `upper-body` also returns chest, back, shoulders and arms; `lower-body` also returns legs; `full-body` applies no category filter. `favorites=true` returns only favourites.

## Routines
| Route | Body | Returns |
| --- | --- | --- |
| GET /routines | | Routine[]; last used first, then by name |
| POST /routines | `{name, category_ids: [1+], exercises: [{exercise_id, target_sets?}]}` | 201 Routine |
| PUT /routines/{id} | the same, replaces everything | Routine |
| DELETE /routines/{id} | | 204; sessions made from it stay as they are |

`name` 1..60 characters, 1..30 exercises in the given order (no duplicates), `target_sets` 1..20, at most 50 routines per user (409). Starting or logging a session from a routine sets `last_used_on` to the session's date if that is later.

## Rules
- A session open longer than 2 hours is ended with `ended_at = started_at + 2h`. This is applied whenever the user's sessions are read or written, before anything else. `auto_end_at` is always `started_at + 2h`.
- Exercises and sets can be added, changed and removed before and after a session ends.
- `arranged` is true once the user changed the order: positions are then the order to show. Before, the app shows exercises added by hand first, the latest on top, then those of the routine.
- Swapping an exercise without sets replaces it. With sets, `move_sets` moves them to the new exercise (422 if the tracking type differs); otherwise they stay, and the new exercise follows right after with the rest of the target sets.
- `best` is the user's best set of that exercise (as in Statistics) in sessions started before this one, null if there is none. `previous` and `best` are the same whenever a SessionExercise is returned.
- Past sessions: `ended_at` after `started_at`, at most 6 hours long, not in the future, not more than 2 years ago, and `date` within 1 day of the UTC date of `started_at`. Otherwise 422.
- Emails are lowercased. Passwords: 8 characters minimum, 72 bytes maximum.

## Profile and account
`phase`: bulk, cut, maintain.

| Route | Body / query | Returns |
| --- | --- | --- |
| PATCH /auth/me | any of `{name, height_cm, phase, phase_started_on, target_weight_kg, weekly_goal, theme}` | User |
| PUT /auth/password | `{current_password, new_password}` | `{access_token, token_type, user}`; 400 if the current one is wrong |

- `height_cm` 100..250, `target_weight_kg` 30..300, `weekly_goal` 1..7. `theme` is one of crimson, terracotta, rose, plum, ocean, cocoa. All except `name`, `weekly_goal` and `theme` can be cleared with null.
- Changing `phase` without `phase_started_on` sets the start to the server's UTC date. Clearing `phase` clears the start.
- Tokens carry the user's `token_version` (missing counts as 0). Changing or resetting a password raises it, which signs out every other device.

## Body measurements
```
Measurement {id, date, weight_kg|null, body_fat_pct|null, chest_cm|null, waist_cm|null, hips_cm|null, shoulders_cm|null, arms_cm|null, thighs_cm|null, notes|null}
```

| Route | Body / query | Returns |
| --- | --- | --- |
| GET /measurements | `limit=100` (max 500) | Measurement[] newest first |
| PUT /measurements/{date} | any of the values | Measurement; creates the day or updates only the fields sent |
| DELETE /measurements/{id} | | 204 |

- At least one value must remain (422). The date cannot be more than 1 day after the server's UTC date.
- Bounds: weight_kg 20..400, body_fat_pct 2..70, the rest 10..300.

## Paws
Points for getting stronger, always calculated from the sets. One paw is about 1% more than the best of the last 8 weeks (56 days) on the same exercise.
- Set score: `weight * (30 + reps) / 30`, or the weight itself for 1 rep; reps above 12 count half. `bodyweight_reps` adds the body weight of that day (70 kg if unknown), `duration` is `(body weight + weight) * seconds^0.25`. Cardio earns none.
- The best 3 working sets are compared by rank with the best score at that rank. Gains are averaged over the sets of last time (at most 3); a missing set adds 0, extra sets are ignored.
- Weight above the heaviest of the 8 weeks counts up to one step (2 kg dumbbells, 2.5 kg otherwise) or 10%, whichever is more.
- Below 0.25% is 0, otherwise a whole number, at most 10 per exercise and session.
- More than 5% below that best (about two reps on every set) costs 1 paw per further percent, at most 10. Staying there costs nothing more, and doing better returns what was lost. Nothing is lost while the session runs. Totals can be negative.
- `sets_mark` is true when there is nothing to compare with. In a cut, matching last time earns 1; each session keeps the phase it was done in.

```
GET /stats/paws?today=  -> [{month, paws, exercises: [{exercise_id, name, paws}]}]   // month is its first day; latest first, at most 12
```

## Statistics
Computed from the user's own data. `today` is the user's local date (within 1 day of UTC). Weeks start on Monday. Warm-up sets never count. `calories` is a rough estimate for ended sessions with working sets: body weight * hours * 7 for logged cardio time and * 3.5 for the rest, rounded to tens per session. It uses the latest weight up to that day, or else the first one after it, and is null when there is nothing to estimate from. e1RM is Epley: `weight * (1 + reps / 30)`, or the weight itself for 1 rep; only `weight_reps` sets of at most 12 reps.

```
GET /stats/overview?today=  ->
{
  week: {days_trained, goal, dates: [date]},
  streak_weeks,                                  // weeks in a row that met the goal; the current week counts once met and never breaks it
  month: {sessions, sessions_previous, calories|null, calories_previous|null, sets, minutes, paws, paws_previous},   // previous = same days of last month
  weeks: [{start, sessions, calories|null, sets, minutes}],   // last 8 weeks, oldest first, empty weeks included
  categories: [{category: Category, sets}],      // working sets by exercise category, last 28 days, most first
  records: [{exercise_id, name, weight_kg, reps, e1rm_kg, previous_e1rm_kg, date, session_id}],  // last 30 days, newest first, max 30
  body: {date, weight_kg, change_kg|null, change_days|null} | null,   // latest weight, change against the one closest to 30 days before it (at least 7 days apart)
  total_sessions,
  insights: [Insight]
}
Insight {kind, tone: "praise"|"nudge"|"warning", title, text, link: {to: "start"|"body"|"exercise", exercise_id|null} | null}

GET /stats/recap?today=&month=YYYY-MM  ->
{
  month, finished,                               // month is its first day; finished is false for the current one
  totals: {days, sessions, sets, minutes, calories|null, paws},
  previous: the same | null,                     // the month before, only its same days while the month runs; null without sessions
  moods: [{mood, days}],                         // most days first; the last session of a day decides
  records: [as in the overview],                 // one per exercise, from the best before the month to the best in it; biggest step first
  exercises: [{exercise_id, name, paws}]         // most paws first
}

GET /stats/exercises  ->  [{exercise: Exercise, sessions, last_date, best: BestSet|null}]   // logged by the user, latest added first
GET /stats/exercises/{id}  ->  {exercise: Exercise, best: BestSet|null, points: [{date, session_id, top_weight_kg|null, e1rm_kg|null, reps, duration_s|null, distance_m|null, sets}]}   // one per session, oldest first; 404 if never logged
BestSet {weight_kg|null, reps|null, duration_s|null, distance_m|null, e1rm_kg|null, date}
```

A record needs an earlier session with that exercise to beat; the first time is not a record. The best set is by e1RM, then reps, duration or distance, whichever fits the tracking type.

Insights, at most 4, warnings first, then nudges, then praise. Texts are short, friendly and concrete, with real numbers:

| kind | When |
| --- | --- |
| measure_due (nudge) | No measurement yet and at least 3 sessions, or the latest is 30 or more days old |
| weight_stable (nudge) | Weight changed less than 0.5 kg over 28 or more days while the phase is bulk or cut |
| wrong_way (warning) | Weight moved 1 kg or more against the phase (up in cut, down in bulk) since 28 or so days ago, within the phase |
| plateau (nudge) | An exercise done in at least 4 sessions during the last 42 days whose best e1RM in the last 21 days does not beat the best before that. At most 1, the most trained; suggest a small step such as +2.5 kg (+2 kg for dumbbells) or +1 rep |
| neglected (nudge) | Of Chest, Back, Shoulders, Arms, Legs: trained in the last 60 days but not in the last 14, while others were. At most 1 |
| inactive (nudge) | At least 1 session ever, none in the last 7 days |
| goal_met (praise) | The weekly goal is met |
| record (praise) | A record in the last 7 days |

## Administration
Admins have every normal feature, plus these routes (403 for others):

| Route | Body | Returns |
| --- | --- | --- |
| GET /admin/users | | `[{id, email, name, is_admin, created_at, sessions, last_session_date|null}]` oldest first |
| PUT /admin/users/{id}/password | `{new_password}` | 204 |
| DELETE /admin/users/{id} | | 204, removes the user and all their data; 400 for yourself or another admin |
