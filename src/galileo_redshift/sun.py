"""Separate a Sun-driven error from a violation of relativity.

An error that points at the Sun, such as mismodelled sunlight pressure on the
orbit or heating of the clock, repeats once per orbit with its peak fixed
relative to the Sun. Split into the two shapes of `orbit_pattern`, it gives

    like relativity  =  K cos(b) sin(a + lag)
    unlike           =  K cos(b) cos(a + lag)

where a is the Sun's angle from perigee, measured in the orbit plane along the
direction of motion, and b its height above that plane. Both go round once a
year. A violation of relativity is constant, so a year of data tells them apart.
"""
from __future__ import annotations

from datetime import date

import numpy as np

from .fit import DaySeries, orbit_pattern
from .products import SatelliteDay
from .relativity import GM, OMEGA_E, inertial_state


def sun_direction(day: date) -> np.ndarray:
    """Unit vector to the Sun at noon, in Earth-fixed axes frozen at 0h.

    Those are the axes `inertial_state` uses. Low precision (about 0.01 degree).
    """
    n = (day - date(2000, 1, 1)).days  # days from J2000 to noon
    g = np.radians(357.528 + 0.9856003 * n)
    lon = np.radians(280.460 + 0.9856474 * n + 1.915 * np.sin(g) + 0.020 * np.sin(2 * g))
    tilt = np.radians(23.439)
    x, y, z = np.cos(lon), np.cos(tilt) * np.sin(lon), np.sin(tilt) * np.sin(lon)
    s = np.radians((280.46062 + 360.98564737 * (n - 0.5)) % 360)  # sidereal angle at 0h
    return np.array([np.cos(s) * x + np.sin(s) * y, -np.sin(s) * x + np.cos(s) * y, z])


def sun_angles(d: SatelliteDay) -> tuple[float, float]:
    """(height above the orbit plane, angle from perigee along the motion), radians."""
    r, v = (q[0] for q in inertial_state(d.t_orbit, d.r_ecef, np.array([43200.0, 43230.0])))
    h = np.cross(r, v)
    e = np.cross(v, h) / GM - r / np.linalg.norm(r)
    h, e = h / np.linalg.norm(h), e / np.linalg.norm(e)
    s = sun_direction(d.day)
    return float(np.arcsin(s @ h)), float(np.arctan2(s @ np.cross(h, e), s @ e))


def _design(b, a):
    s, c = np.cos(b) * np.sin(a), np.cos(b) * np.cos(a)
    one, zero = np.ones_like(s), np.zeros_like(s)
    return np.vstack([np.column_stack([one, zero, s, c]), np.column_stack([zero, one, c, -s])])


def fit_sun(series: list[DaySeries], angles: list[tuple[float, float]], draws: int = 1000) -> dict:
    """Fit two constants plus one shared Sun term (size and lag) to daily patterns.

    Errors come from resampling whole days.
    """
    b, a = np.array(angles).T
    y = np.array([orbit_pattern([s]) for s in series]) * 1e12  # ps

    def solve(i):
        return np.linalg.lstsq(_design(b[i], a[i]), y[i].T.ravel(), rcond=None)[0]

    everything = np.arange(len(series))
    p = solve(everything)
    rng = np.random.default_rng(0)
    err = np.std([solve(rng.integers(0, len(a), len(a))) for _ in range(draws)], axis=0)
    model = (_design(b, a) @ p).reshape(2, -1).T
    per_ps = 1e-12 / (max(s.swing for s in series) / 2)  # amplitude -> alpha_total
    return {
        "days": [str(s.day) for s in series],
        "daily_ps": y.tolist(),
        "model_ps": model.tolist(),
        "sun_ps": float(np.hypot(p[2], p[3])),
        "sun_ps_error": float(np.hypot(err[2] * p[2], err[3] * p[3]) / np.hypot(p[2], p[3])),
        "lag_deg": float(np.degrees(np.arctan2(p[3], p[2]))),
        "constant_ps": [[p[0], err[0]], [p[1], err[1]]],
        "alpha_gravity": 2 * p[0] * per_ps,
        "alpha_gravity_error": 2 * err[0] * per_ps,
        "day_scatter_ps": [float(y.std()), float((y - model).std())],
    }
