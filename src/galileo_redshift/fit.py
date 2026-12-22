"""Fit clock data for a deviation from general relativity.

Each day has its own clock offset and drift. One number, alpha, is shared:

    physical clock - GR prediction = (a_day + b_day t) + alpha * template

* template = whole relativistic shift    -> alpha_total
* template = gravitational shift alone   -> alpha_grav (velocity part assumed exact)

On a Kepler orbit the two parts vary equally, so alpha_grav = 2 alpha_total.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .products import SatelliteDay
from .relativity import conventional_term, inertial_state, predicted_shift

MIN_SAMPLES = 2000


@dataclass
class DaySeries:
    """One satellite-day, with a straight line removed from every series (s)."""

    sat: str
    day: object
    t: np.ndarray
    published: np.ndarray  # product as released
    physical: np.ndarray  # product with the removed periodic term put back
    gr_grav: np.ndarray
    gr_vel: np.ndarray
    radius: np.ndarray
    swing: float  # peak-to-peak size of the periodic term, before detrending

    @property
    def gr(self):
        return self.gr_grav + self.gr_vel

    @property
    def residual(self):
        return self.physical - self.gr


def detrend(t, y):
    x = (t - t.mean()) / 43200.0
    y = y - y.mean()  # keep the least-squares problem well scaled
    basis = np.column_stack([np.ones_like(x), x])
    return y - basis @ np.linalg.lstsq(basis, y, rcond=None)[0]


def prepare(d: SatelliteDay, j2: bool = True) -> DaySeries | None:
    inside = (d.t_clock >= d.t_orbit[0]) & (d.t_clock <= d.t_orbit[-1])
    t, clock = d.t_clock[inside], d.clock[inside]
    if len(t) < MIN_SAMPLES or len(d.t_orbit) < 280:
        return None
    r, v = inertial_state(d.t_orbit, d.r_ecef, t)
    grav, vel = predicted_shift(t, r, v, j2)
    removed = conventional_term(r, v)
    return DaySeries(
        d.sat, d.day, t,
        detrend(t, clock),
        detrend(t, clock + removed),
        detrend(t, grav), detrend(t, vel),
        np.linalg.norm(r, axis=1),
        float(np.ptp(removed)),
    )


def pattern_sums(series: list[DaySeries]) -> tuple[np.ndarray, np.ndarray]:
    """Per-day normal equations for `orbit_pattern`, shapes (n, 2, 2) and (n, 2)."""
    swing = max(s.swing for s in series) / 2
    half_range = (max(s.radius.max() for s in series) - min(s.radius.min() for s in series)) / 2
    xx, xy = [], []
    for s in series:
        x = np.column_stack([s.gr / swing, detrend(s.t, s.radius) / half_range])
        xx.append(x.T @ x)
        xy.append(x.T @ s.residual)
    return np.array(xx), np.array(xy)


def orbit_pattern(series: list[DaySeries]) -> tuple[float, float]:
    """Split the leftover into two once-per-orbit parts; return amplitudes in s.

    First: the part shaped like the relativistic signal, where a real violation
    would appear. Second: the part shaped like the satellite's distance, a quarter
    of an orbit out of step. Relativity cannot produce the second, so a large value
    there means an orbit or clock error.
    """
    xx, xy = pattern_sums(series)
    a, b = np.linalg.solve(xx.sum(0), xy.sum(0))
    return float(a), float(b)


def fit_alpha(residuals: list[np.ndarray], templates: list[np.ndarray]) -> float:
    """Least-squares alpha. Inputs are detrended per day, so offsets and drifts
    are already projected out and one ratio of sums is the full solution."""
    y, x = np.concatenate(residuals), np.concatenate(templates)
    return float(x @ y / (x @ x))
