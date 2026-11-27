"""Independent recomputation of the roof quote for representative Maine houses.
Written from scratch in Python, without looking at calc.js, from the formulas a roofer uses:
  run = half the width + overhang;  slope = run x sqrt(1 + (rise/12)^2);  area = eave length x slope per side.
Writes one JSON per house into ../jobs/ with the expected numbers, then validate.js compares the engine to them.
Run:  python3 -I check/independent.py
"""
import json, math, os

PRICE = dict(panel=3.45, ridge=28.0, vent=14.0, closure=0.95, foam=19.0, drip=12.5, rake=22.5, valley=28.0,
             sidewall=21.0, endwall=21.0, screws=19.5, under=79.0, boot=14.5, snowbar=29.5, caulk=8.5, paint=8.5,
             strap=2.8, strapscrews=33.5)
TAX = 0.055
MAXPANEL = 22.0
WASTE = 0.03
COV = 3.0  # 36 in panel

def ceil(x): return math.ceil(x - 1e-9)
def pf(p): return math.sqrt(1 + (p / 12) ** 2)
def hipf(p): return math.sqrt(2 + (p / 12) ** 2)

def gable(L, W, p, oh, joined=False):
    run = W / 2 + oh
    slope = run * pf(p)
    eave = L + (oh if joined else 2 * oh)              # a joined end has no rake overhang
    planes = [("rect", eave, slope), ("rect", eave, slope)]
    runs = dict(ridge=eave + (W / 2 if joined else 0), eave=2 * eave, rake=(2 if joined else 4) * slope,
                valley=(2 * run * hipf(p)) if joined else 0, hip=0, endwall=0, sidewall=0, transition=0)
    return planes, runs

def hip(L, W, p, oh):
    Lh, Wh = max(L, W), min(L, W)
    run = Wh / 2 + oh
    slope = run * pf(p)
    eaveLong, eaveShort, ridge = Lh + 2 * oh, Wh + 2 * oh, Lh - Wh
    planes = [("trap", eaveLong, ridge, slope), ("trap", eaveLong, ridge, slope), ("tri", eaveShort, slope), ("tri", eaveShort, slope)]
    runs = dict(ridge=ridge, hip=4 * run * hipf(p), eave=2 * eaveLong + 2 * eaveShort, rake=0, valley=0, endwall=0, sidewall=0, transition=0)
    return planes, runs

def shed(L, W, p, oh, high="wall"):
    """one slope; the high edge meets a wall (endwall flashing), another roof (transition trim) or nothing (capped)"""
    run = W + 2 * oh
    slope = run * pf(p)
    eave = L + 2 * oh
    planes = [("rect", eave, slope)]
    runs = dict(ridge=eave if high == "open" else 0, hip=0, eave=eave, transition=eave if high == "roof" else 0, rake=2 * slope, valley=0, endwall=eave if high == "wall" else 0, sidewall=0)
    return planes, runs

def gambrel(L, W, oh, low=24, up=6, brk=0.5):
    """barn roof: steep lower slope over the outer half of each side, shallow upper slope to the ridge; transition trim at the break"""
    half = W / 2
    lowRun, upRun = half * brk + oh, half * (1 - brk)
    lowSlope, upSlope = lowRun * pf(low), upRun * pf(up)
    eave = L + 2 * oh
    planes = [("rect", eave, lowSlope), ("rect", eave, lowSlope), ("rect", eave, upSlope), ("rect", eave, upSlope)]
    runs = dict(ridge=eave, hip=0, eave=2 * eave, rake=4 * (lowSlope + upSlope), valley=0, endwall=0, sidewall=0, transition=2 * eave)
    return planes, runs

def gable_dormers(n, p, gw=6, gd=8):
    """engine convention: each gable dormer adds two small rect planes, ridge, rakes, eaves, valleys and endwall"""
    planes, runs = [], dict(ridge=0, hip=0, eave=0, rake=0, valley=0, endwall=0, sidewall=0, transition=0)
    for _ in range(n):
        dslope = gw / 2 * pf(p)
        planes += [("rect", gd, dslope), ("rect", gd, dslope)]
        runs["ridge"] += gd; runs["rake"] += 2 * dslope; runs["eave"] += 2 * gd
        runs["valley"] += 2 * gd * pf(p) * 1.1; runs["endwall"] += gw
    return planes, runs

def plane_area(pl):
    if pl[0] == "rect": return pl[1] * pl[2]
    if pl[0] == "trap": return (pl[1] + pl[2]) / 2 * pl[3]
    return pl[1] / 2 * pl[2]

def order_len(slope):
    pieces = 1 if slope <= MAXPANEL else ceil(slope / MAXPANEL)
    piece = slope if pieces == 1 else slope / pieces + 0.5
    return pieces, ceil(piece * 12)                     # inches, rounded up to the inch

def panels(planes):
    groups, base = {}, 0
    for pl in planes:
        slope = pl[-1]
        runs = ceil(pl[1] / COV) if pl[0] == "rect" else ceil(plane_area(pl) / COV / slope)
        pieces, inches = order_len(slope)
        g = groups.setdefault(inches, dict(inches=inches, ppr=pieces, runs=0))
        g["runs"] += runs; base += runs
    extra = ceil(base * WASTE)
    lst = sorted(groups.values(), key=lambda g: -g["inches"])
    lst[0]["runs"] += extra
    for g in lst: g["pieces"] = g["runs"] * g["ppr"]; g["lf"] = g["pieces"] * g["inches"] / 12
    return lst, extra

def house(name, parts, pipes=2, chimneys=0, doors=0, vent=True, under=True, over=False, miles=0, dormers=0, pitch=8, answers=None):
    planes, runs = [], dict(ridge=0, hip=0, eave=0, rake=0, valley=0, endwall=0, sidewall=0, transition=0)
    for pl, ru in parts:
        planes += pl
        for k in runs: runs[k] += ru[k]
    area = sum(plane_area(p) for p in planes)
    groups, extra = panels(planes)
    npanels = sum(g["pieces"] for g in groups); lf = sum(g["lf"] for g in groups)
    R = runs
    ridgeP = ceil((R["ridge"] + R["hip"]) / 10)
    exp = dict(area=round(area, 1), ridge=round(R["ridge"], 2), eave=round(R["eave"], 2), rake=round(R["rake"], 2),
               valley=round(R["valley"], 2), hip=round(R["hip"], 2), panels=npanels, panelsLF=round(lf, 1),
               longestPanelIn=groups[0]["inches"], ridgePieces=ridgeP,
               ridgeVentRolls=(2 * ceil(R["ridge"] / 10)) if vent and R["ridge"] > 0 else 0,
               lowerClosures=ceil(R["eave"] / 3), dripPieces=ceil(R["eave"] / 10), rakePieces=ceil(R["rake"] / 10),
               valleyPieces=ceil(R["valley"] / 10), endwallPieces=ceil(R["endwall"] / 10), transitionPieces=ceil(R["transition"] / 10))
    screws = area * 1 + ridgeP * 30
    if R["hip"] + R["valley"] > 0: screws *= 1.10
    exp["screwBags"] = ceil(screws / 250)
    exp["underRolls"] = ceil(area * 1.1 / 950) if under else 0
    upperLF = (0 if vent else 2 * R["ridge"]) + R["endwall"]
    exp["upperClosures"] = ceil(upperLF / 3)
    sealLF = 2 * R["hip"] + 2 * R["valley"]
    exp["foamRolls"] = ceil(sealLF / 20)
    trimLF = 2 * R["ridge"] + 2 * R["hip"] + R["eave"] + R["rake"] + 2 * R["valley"] + R["sidewall"] + R["endwall"] + R["transition"]
    caulk = max(1, ceil(trimLF / 100 * 1.25))
    strapLF = area / 2 if over else 0
    strapBoards = ceil(strapLF * 1.05 / 10) if over else 0
    strapBags = ceil(strapLF / (16 / 12) / 250) if over else 0
    mat = (lf * PRICE["panel"] + ridgeP * PRICE["ridge"] + exp["ridgeVentRolls"] * PRICE["vent"]
           + (exp["upperClosures"] + exp["lowerClosures"]) * PRICE["closure"] + exp["foamRolls"] * PRICE["foam"]
           + exp["dripPieces"] * PRICE["drip"] + exp["rakePieces"] * PRICE["rake"] + exp["valleyPieces"] * PRICE["valley"]
           + exp["endwallPieces"] * PRICE["endwall"] + exp["transitionPieces"] * 23.0
           + exp["screwBags"] * PRICE["screws"] + exp["underRolls"] * PRICE["under"] + pipes * PRICE["boot"]
           + doors * PRICE["snowbar"] + caulk * PRICE["caulk"] + PRICE["paint"]
           + strapBoards * PRICE["strap"] + strapBags * PRICE["strapscrews"])
    deliv = 0 if miles <= 0 else 50 if miles <= 30 else round(miles * 3.2, 2) if miles <= 55 else round(miles * 3.75, 2)
    exp["materials"] = round(mat, 2); exp["tax"] = round(mat * TAX, 2); exp["total"] = round(mat + mat * TAX + deliv, 2)
    return dict(name=name, source="check/independent.py (from-scratch Python, 2026-11-27)", tolerancePct=0.5, answers=answers, expected=exp)

OH = 1.0
cases = [
    house("Cape 26x40, 12/12, 12 in overhang, 2 pipes, 1 chimney, 1 doorway, 20 mi", [gable(40, 26, 12, OH)], chimneys=1, doors=1, miles=20, pitch=12,
          answers=dict(shape="gable", length=40, width=26, pitch=12, overhangIn=12, pipes=2, chimneys=1, doors=1, miles=20)),
    house("Ranch 28x48, 4/12, 12 in overhang, picked up", [gable(48, 28, 4, OH)], pitch=4,
          answers=dict(shape="gable", length=48, width=28, pitch=4, overhangIn=12, pipes=2, miles=0)),
    house("Colonial 28x40 with 24x24 garage wing, 8/12, 12 in, 45 mi", [gable(40, 28, 8, OH), gable(24, 24, 8, OH, joined=True)], miles=45, pitch=8,
          answers=dict(shape="lshape", length=40, width=28, wingLength=24, wingWidth=24, pitch=8, overhangIn=12, pipes=2, miles=45)),
    house("Hip roof 30x44, 6/12, 18 in overhang", [hip(44, 30, 6, 1.5)], pitch=6,
          answers=dict(shape="hip", length=44, width=30, pitch=6, overhangIn=18, pipes=2, miles=0)),
    house("Garage 24x32, 6/12, 6 in overhang, over shingles, no vent, no pipes", [gable(32, 24, 6, 0.5)], pipes=0, vent=False, over=True, pitch=6,
          answers=dict(shape="gable", length=32, width=24, pitch=6, overhangIn=6, pipes=0, ridgeVent=False, overShingles=True, miles=0)),
    house("Addition 16x24 shed roof against the house wall, 3/12, 12 in overhang, 1 pipe, no underlayment", [shed(24, 16, 3, OH, "wall")], pipes=1, under=False, pitch=3,
          answers=dict(shape="shed", highSide="wall", length=24, width=16, pitch=3, overhangIn=12, pipes=1, underlayment=False, miles=0)),
    house("Gambrel barn 30x40, steep 24/12 lower and 6/12 upper, 12 in overhang, no pipes", [gambrel(40, 30, OH)], pipes=0, pitch=12,
          answers=dict(shape="gambrel", length=40, width=30, pitch=12, overhangIn=12, pipes=0, miles=0)),
    house("Cape 28x36, 12/12, 12 in, 2 gable dormers, 80 mi", [gable(36, 28, 12, OH), gable_dormers(2, 12)], miles=80, pitch=12, dormers=2,
          answers=dict(shape="gable", length=36, width=28, pitch=12, overhangIn=12, pipes=2, dormersGable=2, miles=80)),
    house("Big barn 40x80, 6/12, 12 in: 24 ft slopes need two panels each", [gable(80, 40, 6, OH)], pitch=6,
          answers=dict(shape="gable", length=80, width=40, pitch=6, overhangIn=12, pipes=2, miles=0)),
]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jobs")
for i, c in enumerate(cases, 1):
    fn = os.path.join(out, "house-%02d.json" % i)
    json.dump(c, open(fn, "w"), indent=1)
    e = c["expected"]
    print("%-70s area %7.0f  panels %3d  lf %6.0f  total $%8.2f" % (c["name"][:70], e["area"], e["panels"], e["panelsLF"], e["total"]))
