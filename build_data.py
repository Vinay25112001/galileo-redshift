"""Export the study's results to data.js for the website.

    python site/build_data.py        (run from the repository root)
"""
import json
from datetime import date, timedelta
from pathlib import Path

import numpy as np

from galileo_redshift.analysis import TARGETS, load, sun_result
from galileo_redshift.fit import orbit_pattern
from galileo_redshift.products import get_day
from galileo_redshift.relativity import GM, conventional_term, inertial_state
from galileo_redshift.sun import sun_angles, sun_direction

DATA = Path("data")
SHOW = date(2022, 3, 7)
START = date(2022, 3, 6)


def orbit_axes(raw):
    """Axes of E14's orbit: p towards the closest point, q along the motion there, h normal."""
    r, v = (k[0] for k in inertial_state(raw.t_orbit, raw.r_ecef, np.array([43200.0, 43230.0])))
    h = np.cross(r, v)
    p = np.cross(v, h) / GM - r / np.linalg.norm(r)
    p, h = p / np.linalg.norm(p), h / np.linalg.norm(h)
    return np.array([p, np.cross(h, p), h])


def one_day():
    t = np.arange(0, 86401, 300.0)
    raw, series = get_day(SHOW, DATA), load([SHOW], DATA)
    out = {}
    for sat in TARGETS:
        r, v = inertial_state(raw[sat].t_orbit, raw[sat].r_ecef, t)
        s = series[sat][0]
        out[sat] = {
            "ns": np.round(conventional_term(r, v) * 1e9, 2).tolist(),
            "left_ps": np.round(np.interp(np.arange(0, 86400, 120.0), s.t, s.residual) * 1e12, 1).tolist(),
        }
    return {"date": str(SHOW), "step_s": 300, "left_step_s": 120, "sats": out}


def scene():
    """One orbit of each satellite for the 3D view, in thousands of km on E14's orbit axes."""
    raw, series = get_day(SHOW, DATA), load([SHOW], DATA)
    axes = orbit_axes(raw["E14"])
    r, v = inertial_state(raw["E14"].t_orbit, raw["E14"].r_ecef, np.array([0.0, 30.0]))
    a = 1 / (2 / np.linalg.norm(r[0]) - v[0] @ v[0] / GM)
    period = 2 * np.pi * np.sqrt(a**3 / GM)
    t = np.linspace(0, period, 241)
    sats = {}
    for sat in TARGETS:
        r, v = inertial_state(raw[sat].t_orbit, raw[sat].r_ecef, t)
        s = series[sat][0]
        ns = conventional_term(r, v) * 1e9
        sats[sat] = {
            "pqh": np.round(r @ axes.T / 1e6, 3).tolist(),
            "ns": np.round(ns, 2).tolist(),
            "read": np.round(ns + np.interp(t, s.t, s.residual) * 1e9, 3).tolist(),
        }
    year = [START + timedelta(10 * i) for i in range(36)]
    return {
        "period_s": round(period), "sats": sats,
        "axes": np.round(axes, 6).tolist(),  # Earth-fixed axes at 0h -> orbit axes
        "sun": np.round(axes @ sun_direction(SHOW), 4).tolist(),
        "sun_angles": [np.round(sun_angles(get_day(d, DATA)["E18"]), 4).tolist() for d in year],
    }


def daily(days):
    series = load(days, DATA)
    return {
        "days": [str(d) for d in days],
        **{sat: [round(orbit_pattern([s])[0] * 1e12, 1) for s in series[sat]] for sat in TARGETS},
    }


def main():
    year = [START + timedelta(10 * i) for i in range(36)]
    series = load(year, DATA)
    sun = sun_result(series, DATA)
    out = {
        "day": one_day(),
        "scene": scene(),
        "month": daily([START + timedelta(i) for i in range(30)]),
        "year": {
            "days": sun["E14"]["days"],
            **{s: [round(p[0], 1) for p in sun[s]["daily_ps"]] for s in TARGETS},
            "model": {s: [round(p[0], 1) for p in sun[s]["model_ps"]] for s in TARGETS},
        },
        "sun": {s: {k: sun[s][k] for k in ("sun_ps", "sun_ps_error", "lag_deg", "alpha_gravity", "alpha_gravity_error")} for s in TARGETS},
    }
    Path("site/data.js").write_text("window.GALILEO = " + json.dumps(out, separators=(",", ":")) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
