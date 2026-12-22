"""Build app/seed/exercises.json from yuhonas/free-exercise-db (public domain).

    python scripts/build_exercises.py <source.json> <output.json>

Rules set the category and tracking type; the tables below correct what rules get wrong.
All tables are keyed by the source name, and unknown names fail the build.
"""

import json
import sys
from collections import Counter
from pathlib import Path


def names(block: str) -> set[str]:
    return {line.strip() for line in block.strip().splitlines()}


# Sprint-coaching drills with nothing useful to log in a gym.
SKIP = names("""
    Kneeling Arm Drill
    Linear 3-Part Start Technique
    Linear Acceleration Wall Drill
    Moving Claw Series
    Single-Cone Sprint Drill
""")

# Names people actually search for.
RENAME = {
    "Ab Roller": "Ab Wheel Rollout",
    "Barbell Bench Press - Medium Grip": "Barbell Bench Press",
    "Barbell Incline Bench Press - Medium Grip": "Incline Barbell Bench Press",
    "Barbell Squat": "Barbell Back Squat",
    "Bicycling, Stationary": "Stationary Bike",
    "Butt Lift (Bridge)": "Glute Bridge",
    "Butterfly": "Pec Deck (Machine Fly)",
    "Dips - Chest Version": "Dips (Chest)",
    "Dips - Triceps Version": "Dips (Triceps)",
    "Floor Glute-Ham Raise": "Nordic Hamstring Curl",
    "Knee/Hip Raise On Parallel Bars": "Captain's Chair Knee Raise",
    "Leverage Chest Press": "Machine Chest Press",
    "Leverage Iso Row": "Machine Row",
    "Pullups": "Pull-Up",
    "Push-Ups - Close Triceps Position": "Close-Grip Push-Up",
    "Pushups": "Push-Up",
    "Reverse Machine Flyes": "Reverse Pec Deck (Machine Rear Delt Fly)",
    "Rope Jumping": "Jump Rope",
    "Rowing, Stationary": "Rowing Machine",
    "Side Bridge": "Side Plank",
    "Side Lateral Raise": "Dumbbell Lateral Raise",
    "Split Squat with Dumbbells": "Bulgarian Split Squat",
    "Standing Military Press": "Barbell Overhead Press (Military Press)",
    "T-Bar Row with Handle": "T-Bar Row",
    "Thigh Abductor": "Hip Abduction Machine",
    "Thigh Adductor": "Hip Adduction Machine",
    "V-Bar Pullup": "V-Bar Pull-Up",
    "Weighted Pull Ups": "Weighted Pull-Up",
    "Weighted Squat": "Belt Squat",
}

EQUIPMENT = {
    "bands": "band",
    "body only": "bodyweight",
    "e-z curl bar": "ez bar",
    "foam roll": "foam roller",
    "kettlebells": "kettlebell",
}

MUSCLE_CATEGORY = {
    "abdominals": "core",
    "abductors": "legs",
    "adductors": "legs",
    "biceps": "arms",
    "calves": "legs",
    "chest": "chest",
    "forearms": "arms",
    "glutes": "legs",
    "hamstrings": "legs",
    "lats": "back",
    "lower back": "back",
    "middle back": "back",
    "neck": "shoulders",
    "quadriceps": "legs",
    "shoulders": "shoulders",
    "traps": "back",
    "triceps": "arms",
}

CATEGORY_OVERRIDES = {
    "full-body": names("""
        Alternating Hang Clean
        Atlas Stone Trainer
        Atlas Stones
        Bear Crawl Sled Drags
        Bottoms-Up Clean From The Hang Position
        Burpees
        Clean and Press
        Conan's Wheel
        Double Kettlebell Alternating Hang Clean
        Double Kettlebell Jerk
        Double Kettlebell Snatch
        Dumbbell Clean
        Farmer's Walk
        Forward Drag with Press
        Inchworm
        Keg Load
        Kettlebell Dead Clean
        Kettlebell Hang Clean
        Kettlebell Sumo High Pull
        Kettlebell Thruster
        Kettlebell Turkish Get-Up (Lunge style)
        Kettlebell Turkish Get-Up (Squat style)
        Log Lift
        One-Arm Kettlebell Clean
        One-Arm Kettlebell Clean and Jerk
        One-Arm Kettlebell Jerk
        One-Arm Kettlebell Snatch
        One-Arm Kettlebell Split Jerk
        One-Arm Kettlebell Split Snatch
        One-Arm Kettlebell Swings
        One-Arm Open Palm Kettlebell Clean
        Open Palm Kettlebell Clean
        Overhead Slam
        Power Clean
        Rickshaw Carry
        Sandbag Load
        Sledgehammer Swings
        Smith Machine Hang Power Clean
        Snatch Pull
        Squat Jerk
        Tire Flip
        Two-Arm Kettlebell Clean
        Two-Arm Kettlebell Jerk
        Vertical Swing
        Yoke Walk
    """),
    "back": names("""
        Barbell Deadlift
        Clean Shrug
        Lower Back Curl
        Snatch Shrug
    """),
    "shoulders": names("""
        Jerk Balance
        Push Press
        Push Press - Behind the Neck
        Rack Delivery
        Smith Machine Upright Row
        Standing Dumbbell Upright Row
        Upright Cable Row
        Upright Row - With Bands
    """),
    "legs": names("""
        Frankenstein Squat
        Jerk Dip Squat
        Kneeling Jump Squat
        Olympic Squat
        Overhead Squat
        Reverse Lunge with Torso Rotation
        Romanian Deadlift from Deficit
        Wide Stance Stiff Legs
    """),
    "core": names("""
        Mountain Climbers
    """),
    "cardio": names("""
        Battling Ropes
        Carioca Quick Step
        Fast Skipping
    """),
}

TRACKING_OVERRIDES = {
    "weight_reps": names("""
        Chain Handle Extension
        Chain Press
        Donkey Calf Raises
        Front Plate Raise
        Lying Face Down Plate Neck Resistance
        Lying Face Up Plate Neck Resistance
        Otis-Up
        Plate Twist
        Reverse Plate Curls
        Seated Head Harness Neck Resistance
        Sled Overhead Triceps Extension
        Sled Reverse Flye
        Sled Row
        Sledgehammer Swings
        Svend Press
        Trap Bar Deadlift
        Weighted Ball Side Bend
        Weighted Squat
        Wrist Roller
    """),
    "bodyweight_reps": names("""
        Barbell Ab Rollout
        Barbell Ab Rollout - On Knees
        Barbell Rollout from Bench
        Bodyweight Flyes
        Burpees
        Calf Raise On A Dumbbell
        Front Leg Raises
        Glute Ham Raise
        Groiners
        Inchworm
        Iron Crosses (stretch)
        Lower Back Curl
        Plyo Kettlebell Pushups
        Prone Manual Hamstring
        Rear Leg Raises
        Reverse Lunge with Torso Rotation
        Scissor Kick
        Side Leg Raises
        Sit Squats
        Toe Touchers
        Torso Rotation
        Weighted Crunches
        Windmills
    """),
    # Loaded carries and drags land here: duration keeps an optional weight, and the load
    # is what progresses. distance_duration has no weight.
    "duration": names("""
        Aqua Jogging
        Backward Drag
        Battling Ropes
        Bear Crawl Sled Drags
        Butt Kicks
        Carioca Quick Step
        Conan's Wheel
        Crucifix
        Farmer's Walk
        Fast Skipping
        Forward Drag with Press
        High Knees
        Jumping Jacks
        Mountain Climbers
        Prowler Sprint
        Rickshaw Carry
        Rope Jumping
        Shadow Boxing
        Sled Drag - Harness
        Sled Overhead Backward Walk
        Sled Push
        Stairmaster
        Step Mill
        Yoke Walk
    """),
}

COMMON = names("""
    Ab Crunch Machine
    Ab Roller
    Arnold Dumbbell Press
    Barbell Bench Press - Medium Grip
    Barbell Curl
    Barbell Deadlift
    Barbell Hip Thrust
    Barbell Incline Bench Press - Medium Grip
    Barbell Shrug
    Barbell Squat
    Bent Over Barbell Row
    Bicycling, Stationary
    Butterfly
    Cable Crossover
    Cable Crunch
    Chin-Up
    Close-Grip Barbell Bench Press
    Concentration Curls
    Crunches
    Decline Barbell Bench Press
    Dips - Chest Version
    Dips - Triceps Version
    Dumbbell Bench Press
    Dumbbell Bicep Curl
    Dumbbell Flyes
    Dumbbell Lunges
    Dumbbell Shoulder Press
    Dumbbell Shrug
    EZ-Bar Curl
    EZ-Bar Skullcrusher
    Elliptical Trainer
    Face Pull
    Farmer's Walk
    Front Barbell Squat
    Front Dumbbell Raise
    Goblet Squat
    Good Morning
    Hack Squat
    Hammer Curls
    Hanging Leg Raise
    Hyperextensions (Back Extensions)
    Incline Dumbbell Curl
    Incline Dumbbell Flyes
    Incline Dumbbell Press
    Leg Extensions
    Leg Press
    Leverage Chest Press
    Leverage Iso Row
    Lying Leg Curls
    Machine Shoulder (Military) Press
    One-Arm Dumbbell Row
    Plank
    Preacher Curl
    Pullups
    Pushups
    Reverse Flyes
    Reverse Machine Flyes
    Romanian Deadlift
    Rope Jumping
    Rowing, Stationary
    Running, Outdoor
    Running, Treadmill
    Russian Twist
    Seated Cable Rows
    Seated Calf Raise
    Seated Leg Curl
    Side Bridge
    Side Lateral Raise
    Smith Machine Squat
    Split Squat with Dumbbells
    Stairmaster
    Standing Biceps Cable Curl
    Standing Calf Raises
    Standing Military Press
    Straight-Arm Pulldown
    Sumo Deadlift
    T-Bar Row with Handle
    Thigh Abductor
    Thigh Adductor
    Trap Bar Deadlift
    Tricep Dumbbell Kickback
    Triceps Overhead Extension with Rope
    Triceps Pushdown
    Triceps Pushdown - Rope Attachment
    Upright Barbell Row
    Walking, Treadmill
    Wide-Grip Lat Pulldown
""")

MISSING_INSTRUCTIONS = {
    "Iron Cross": [
        "Stand holding light dumbbells at your sides.",
        "Raise both arms straight out to the sides to shoulder height, pause, then lower slowly.",
    ],
    "Side Jackknife": [
        "Lie on one side with your legs stacked and your top hand behind your head.",
        "Lift your legs and torso toward each other, squeeze your side, then lower slowly.",
        "Finish the reps and switch sides.",
    ],
}

# Well-known exercises the source lacks:
# slug, name, category, tracking type, equipment, primary, secondary, common, instructions
W, B, D, X = "weight_reps", "bodyweight_reps", "duration", "distance_duration"
EXTRA = [
    (
        "assisted-dip-machine",
        "Assisted Dip (Machine)",
        "chest",
        B,
        "machine",
        ["chest"],
        ["triceps", "shoulders"],
        False,
        [
            "Set the assistance weight and kneel on the pad. Log the assistance as a negative weight.",
            "Lower until your elbows reach about 90 degrees, then press back up.",
        ],
    ),
    (
        "assisted-pull-up-machine",
        "Assisted Pull-Up (Machine)",
        "back",
        B,
        "machine",
        ["lats"],
        ["biceps", "middle back"],
        True,
        [
            "Set the assistance weight and kneel on the pad. Log the assistance as a negative weight.",
            "Pull until your chin passes the handles, then lower to straight arms.",
        ],
    ),
    (
        "bayesian-curl",
        "Bayesian Cable Curl",
        "arms",
        W,
        "cable",
        ["biceps"],
        ["forearms"],
        False,
        [
            "Face away from a low pulley with the handle in one hand and your arm behind your torso.",
            "Curl without moving your elbow forward, then lower to a full stretch.",
        ],
    ),
    (
        "bird-dog",
        "Bird Dog",
        "core",
        B,
        "bodyweight",
        ["abdominals"],
        ["lower back", "glutes"],
        False,
        [
            "Start on hands and knees with a flat back.",
            "Reach one arm forward and the opposite leg back, pause, return and switch sides.",
        ],
    ),
    (
        "cable-lateral-raise",
        "Cable Lateral Raise",
        "shoulders",
        W,
        "cable",
        ["shoulders"],
        ["traps"],
        True,
        [
            "Stand side-on to a low pulley and hold the handle in the far hand.",
            "Raise your arm out to shoulder height, then lower slowly.",
        ],
    ),
    (
        "chest-supported-dumbbell-row",
        "Chest-Supported Dumbbell Row",
        "back",
        W,
        "dumbbell",
        ["middle back"],
        ["lats", "biceps", "shoulders"],
        True,
        [
            "Lie chest down on a bench set to about 30-45 degrees with a dumbbell in each hand.",
            "Row your elbows back, squeeze your shoulder blades, then lower to straight arms.",
        ],
    ),
    (
        "copenhagen-plank",
        "Copenhagen Plank",
        "core",
        D,
        "bodyweight",
        ["adductors"],
        ["abdominals"],
        False,
        [
            "Lie on your side with your top leg on a bench and your forearm on the floor.",
            "Lift your hips into a straight line and hold. Repeat on the other side.",
        ],
    ),
    (
        "dead-hang",
        "Dead Hang",
        "back",
        D,
        "bodyweight",
        ["forearms"],
        ["lats", "shoulders"],
        False,
        ["Hang from a pull-up bar with straight arms and a firm grip.", "Hold for time."],
    ),
    (
        "dumbbell-romanian-deadlift",
        "Dumbbell Romanian Deadlift",
        "legs",
        W,
        "dumbbell",
        ["hamstrings"],
        ["glutes", "lower back"],
        True,
        [
            "Stand holding dumbbells in front of your thighs, knees slightly bent.",
            "Push your hips back with a flat back until your hamstrings stretch, then stand up.",
        ],
    ),
    (
        "dumbbell-thruster",
        "Dumbbell Thruster",
        "full-body",
        W,
        "dumbbell",
        ["quadriceps", "shoulders"],
        ["glutes", "triceps"],
        False,
        [
            "Hold dumbbells at your shoulders and squat to depth.",
            "Drive up and press the dumbbells overhead in one motion.",
        ],
    ),
    (
        "dumbbell-walking-lunge",
        "Dumbbell Walking Lunge",
        "legs",
        W,
        "dumbbell",
        ["quadriceps"],
        ["glutes", "hamstrings"],
        True,
        [
            "Hold a dumbbell in each hand and step forward into a lunge.",
            "Drive through the front foot and step straight into the next lunge.",
        ],
    ),
    (
        "hanging-knee-raise",
        "Hanging Knee Raise",
        "core",
        B,
        "bodyweight",
        ["abdominals"],
        ["forearms"],
        True,
        [
            "Hang from a pull-up bar with straight arms.",
            "Raise your knees toward your chest without swinging, then lower slowly.",
        ],
    ),
    (
        "hollow-hold",
        "Hollow Body Hold",
        "core",
        D,
        "bodyweight",
        ["abdominals"],
        [],
        False,
        [
            "Lie on your back with your arms overhead and legs straight.",
            "Press your lower back into the floor, lift shoulders and legs slightly, and hold.",
        ],
    ),
    (
        "incline-walk",
        "Incline Treadmill Walk",
        "cardio",
        X,
        "machine",
        ["quadriceps"],
        ["glutes", "calves", "hamstrings"],
        False,
        ["Set the treadmill to a steep incline and walk at a steady pace without holding on."],
    ),
    (
        "hip-thrust-machine",
        "Hip Thrust Machine",
        "legs",
        W,
        "machine",
        ["glutes"],
        ["hamstrings"],
        False,
        [
            "Sit with your back on the pad and secure the belt or pad over your hips.",
            "Drive your hips up to full extension, squeeze, then lower with control.",
        ],
    ),
    (
        "kettlebell-swing",
        "Kettlebell Swing",
        "full-body",
        W,
        "kettlebell",
        ["hamstrings", "glutes"],
        ["lower back", "shoulders"],
        True,
        [
            "Hold the kettlebell with both hands and hike it back between your legs.",
            "Snap your hips forward to swing it to chest height, then let it fall back.",
        ],
    ),
    (
        "l-sit",
        "L-Sit",
        "core",
        D,
        "bodyweight",
        ["abdominals"],
        ["quadriceps", "triceps"],
        False,
        [
            "Support yourself on parallel bars or the floor with straight arms.",
            "Hold your legs straight out in front of you.",
        ],
    ),
    (
        "landmine-press",
        "Landmine Press",
        "shoulders",
        W,
        "barbell",
        ["shoulders"],
        ["chest", "triceps"],
        False,
        [
            "Hold the end of an anchored barbell at shoulder height.",
            "Press it up and forward to a straight arm, then lower with control.",
        ],
    ),
    (
        "machine-lateral-raise",
        "Machine Lateral Raise",
        "shoulders",
        W,
        "machine",
        ["shoulders"],
        ["traps"],
        True,
        [
            "Sit with your arms against the pads.",
            "Raise your elbows out to shoulder height, then lower slowly.",
        ],
    ),
    (
        "pendlay-row",
        "Pendlay Row",
        "back",
        W,
        "barbell",
        ["middle back"],
        ["lats", "biceps", "lower back"],
        False,
        [
            "Bend over with your torso parallel to the floor and the bar on the ground.",
            "Row the bar to your lower chest, then return it to the floor before each rep.",
        ],
    ),
    (
        "pendulum-squat",
        "Pendulum Squat",
        "legs",
        W,
        "machine",
        ["quadriceps"],
        ["glutes"],
        False,
        [
            "Set your back and shoulders against the pads and release the safeties.",
            "Squat as deep as you can control, then push back up.",
        ],
    ),
    (
        "pike-push-up",
        "Pike Push-Up",
        "shoulders",
        B,
        "bodyweight",
        ["shoulders"],
        ["triceps"],
        False,
        [
            "Start in a push-up position with your hips raised high.",
            "Lower your head toward the floor in front of your hands, then press back up.",
        ],
    ),
    (
        "ski-erg",
        "Ski Erg",
        "cardio",
        X,
        "machine",
        ["lats"],
        ["abdominals", "triceps", "shoulders"],
        False,
        [
            "Reach up to the handles, then pull down while hinging at the hips.",
            "Return tall and repeat at a steady pace.",
        ],
    ),
    (
        "suitcase-carry",
        "Suitcase Carry",
        "core",
        D,
        "dumbbell",
        ["abdominals"],
        ["forearms", "traps"],
        False,
        [
            "Hold one heavy dumbbell or kettlebell at your side.",
            "Walk upright without leaning. Repeat on the other side.",
        ],
    ),
    (
        "thruster",
        "Barbell Thruster",
        "full-body",
        W,
        "barbell",
        ["quadriceps", "shoulders"],
        ["glutes", "triceps"],
        False,
        [
            "Hold the bar in the front rack and squat to depth.",
            "Drive up and press the bar overhead in one motion.",
        ],
    ),
    (
        "wall-ball",
        "Wall Ball",
        "full-body",
        W,
        "medicine ball",
        ["quadriceps", "shoulders"],
        ["glutes", "triceps"],
        False,
        [
            "Hold a medicine ball at your chest facing a wall and squat.",
            "Stand up fast, throw the ball to a high target, catch it and repeat.",
        ],
    ),
    (
        "wall-sit",
        "Wall Sit",
        "legs",
        D,
        "bodyweight",
        ["quadriceps"],
        ["glutes"],
        False,
        ["Slide down a wall until your knees and hips are at 90 degrees.", "Hold for time."],
    ),
]


def lookup(table: dict[str, set[str]], name: str) -> str | None:
    return next((value for value, members in table.items() if name in members), None)


def tracking_type(e: dict) -> str:
    if override := lookup(TRACKING_OVERRIDES, e["name"]):
        return override
    kind, equipment = e["category"], e["equipment"]
    if kind == "cardio":
        return X
    if kind == "stretching" or e["force"] == "static":
        return D
    if kind in ("olympic weightlifting", "strongman"):
        return W
    # Band tension has no kg value, so weight stays optional there too.
    if equipment in ("body only", "bands", "exercise ball", "other"):
        return B
    return W


def category(e: dict) -> str:
    if override := lookup(CATEGORY_OVERRIDES, e["name"]):
        return override
    if e["category"] == "cardio":
        return "cardio"
    if e["category"] == "olympic weightlifting":
        return "full-body"
    return MUSCLE_CATEGORY[e["primaryMuscles"][0]]


def check_tables(source: list[dict]) -> None:
    known = {e["name"] for e in source}
    for tables in (CATEGORY_OVERRIDES, TRACKING_OVERRIDES):
        listed = Counter(name for members in tables.values() for name in members)
        if repeated := [name for name, count in listed.items() if count > 1]:
            raise SystemExit(f"Listed under two values: {repeated}")
        known_missing = set(listed) - known
        if known_missing:
            raise SystemExit(f"Not in the source: {sorted(known_missing)}")
    if unknown := (SKIP | COMMON | set(RENAME) | set(MISSING_INSTRUCTIONS)) - known:
        raise SystemExit(f"Not in the source: {sorted(unknown)}")


def build(source: list[dict]) -> list[dict]:
    check_tables(source)
    rows = [
        {
            "source_id": e["id"],
            "name": RENAME.get(e["name"], e["name"]),
            "category": category(e),
            "tracking_type": tracking_type(e),
            "equipment": EQUIPMENT.get(e["equipment"], e["equipment"]),
            "primary_muscles": e["primaryMuscles"],
            "secondary_muscles": e["secondaryMuscles"],
            "instructions": [s.strip() for s in e["instructions"] if s.strip()]
            or MISSING_INSTRUCTIONS[e["name"]],
            "is_common": e["name"] in COMMON,
        }
        for e in source
        if e["name"] not in SKIP
    ]
    rows += [
        {
            "source_id": f"gt-{slug}",
            "name": name,
            "category": cat,
            "tracking_type": tracking,
            "equipment": equipment,
            "primary_muscles": primary,
            "secondary_muscles": secondary,
            "instructions": instructions,
            "is_common": common,
        }
        for slug, name, cat, tracking, equipment, primary, secondary, common, instructions in EXTRA
    ]
    for key in ("source_id", "name"):
        counts = Counter(row[key].lower() for row in rows)
        if repeated := [value for value, count in counts.items() if count > 1]:
            raise SystemExit(f"Duplicate {key}: {repeated}")
    return sorted(rows, key=lambda row: row["source_id"])


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    rows = build(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")))
    # One exercise per line keeps the file small and its diffs readable.
    lines = ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows)
    Path(sys.argv[2]).write_text(f"[\n{lines}\n]\n", encoding="utf-8")
    for key in ("tracking_type", "category", "is_common"):
        print(key, dict(Counter(row[key] for row in rows).most_common()))
    print("total", len(rows))


if __name__ == "__main__":
    main()
