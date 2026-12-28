"""Recalculate a Labs export without any Labs code, and compare.

    python scripts/labs/recompute.py fairway-swing-....json

Angles use the arccosine and arctangent formulas from the raw landmarks, not the app's
method, so a mistake in the app's maths would show up as a difference. Standard library only.
"""
import json
import math
import sys

d = json.load(open(sys.argv[1], encoding="utf-8"))
W, H, cut = d["video"]["width"], d["video"]["height"], d["parameters"]["usableVisibility"]
lead = d["leadSide"]
shortest = d["parameters"]["shortestLimbInTorsos"] * d["parameters"]["torsoPixels"]
name = {n: i for i, n in enumerate(d["landmarks"])}
toward = 1 if lead == "left" else -1
side = {"lead": lead, "trail": "right" if lead == "left" else "left"}
other = lambda n: n.replace("left", "~").replace("right", "left").replace("~", "right")


def point(frame, landmark):
    """Raw normalised model output to pixels, or None. Mirrored video swaps the sides."""
    mirrored = d["setup"]["mirrored"]
    x, y, _, v = d["raw"]["normalised"][frame][name[other(landmark) if mirrored else landmark]]
    if x is None or v < cut or not (0 <= x <= 1 and 0 <= y <= 1):
        return None
    return ((1 - x if mirrored else x) * W, y * H)


def bend(frame, *joints):
    a, b, c = (point(frame, j) for j in joints)
    if not (a and b and c):
        return None
    if min(math.dist(a, b), math.dist(b, c)) < shortest:
        return None
    dot = (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])
    return 180 - math.degrees(math.acos(max(-1, min(1, dot / (math.dist(a, b) * math.dist(c, b))))))


def spine(frame):
    p = [point(frame, n) for n in ("left_hip", "right_hip", "left_shoulder", "right_shoulder")]
    if not all(p):
        return None
    dx = (p[2][0] + p[3][0] - p[0][0] - p[1][0]) / 2
    up = (p[0][1] + p[1][1] - p[2][1] - p[3][1]) / 2
    return toward * math.degrees(math.atan2(dx, up))


checks = {"spine": spine}
for s, body in side.items():
    checks[f"elbow_{s}_2d"] = lambda f, b=body: bend(f, f"{b}_shoulder", f"{b}_elbow", f"{b}_wrist")
    checks[f"knee_{s}_2d"] = lambda f, b=body: bend(f, f"{b}_hip", f"{b}_knee", f"{b}_ankle")

bad = 0
for m in d["metrics"]:
    if m["id"] not in checks or "rawValues" not in m:
        continue
    worst, count = 0.0, 0
    for f, theirs in enumerate(m["rawValues"]):
        ours = checks[m["id"]](f)
        if (ours is None) != (theirs is None):
            bad += 1
        elif ours is not None:
            worst, count = max(worst, abs(ours - theirs)), count + 1
    bad += worst > 0.05
    print(f"{m['label']:24} {count:4} frames, largest difference {worst:.4f} degrees")

at = {p["id"]: p.get("timeMs") for p in d["phases"]}
t = d["timingMs"]
if t["tempo"]:
    ours = (at["P4"] - at["P1"]) / (at["P7"] - at["P4"])
    bad += abs(ours - t["tempo"]["value"]) > 1e-9
    print(f"Tempo                    {ours:.4f}, app {t['tempo']['value']:.4f}")
print("MISMATCH" if bad else "All match")
sys.exit(bool(bad))
