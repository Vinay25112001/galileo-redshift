"""Run the test: E14 and E18, control satellites and the bulge check."""
from __future__ import annotations

from datetime import date
from pathlib import Path

import numpy as np

from .fit import DaySeries, fit_alpha, orbit_pattern, pattern_sums, prepare
from .products import get_day
from .sun import fit_sun, sun_angles

TARGETS = ("E14", "E18")
# Controls noisier than this carry clocks too unstable to say anything about the
# E14/E18 error. The value separates two obvious groups in the March 2022 data
# (under 0.13 ns and over 0.45 ns); it was chosen after looking at them.
QUIET_RMS = 0.3e-9


def load(days: list[date], folder: Path, keep_raw: bool = False) -> dict[str, list[DaySeries]]:
    series: dict[str, list[DaySeries]] = {}
    for day in days:
        for sat, raw in get_day(day, folder, keep_raw).items():
            p = prepare(raw)
            if p is not None:
                series.setdefault(sat, []).append(p)
    return series


def sun_result(series, folder: Path) -> dict:
    """Sun fit for both satellites; needs days spread over most of a year."""
    out = {}
    for sat in TARGETS:
        angles = [sun_angles(get_day(s.day, folder)[sat]) for s in series[sat]]
        out[sat] = fit_sun(series[sat], angles)
    return out


def rms(arrays) -> float:
    return float(np.sqrt(np.mean(np.concatenate(arrays) ** 2)))


def bulge_coefficient(series: list[DaySeries]) -> float:
    """How much of the shift that the standard correction leaves out is in the data.

    1 means it is present at the size GR predicts; 0 means it was already removed.
    """
    left_out = [s.gr - (s.physical - s.published) for s in series]
    return fit_alpha([s.published for s in series], left_out)


def control_alphas(series, target: str) -> dict[str, float]:
    """Fit the target's own signal shape to satellites that do not carry it.

    The spread shows what clock noise, tracking and ordinary orbit errors can
    produce when there is nothing to find.
    """
    shape = {s.day: s for s in series[target]}
    out = {}
    for sat, days in series.items():
        if sat in TARGETS or rms([d.residual for d in days]) > QUIET_RMS:
            continue
        pairs = [(d, shape[d.day]) for d in days if d.day in shape]
        if len(pairs) != len(shape):
            continue
        res, tpl = [], []
        for d, s in pairs:
            _, i, j = np.intersect1d(d.t, s.t, return_indices=True)
            res.append(d.residual[i])
            tpl.append(s.gr[j])
        out[sat] = fit_alpha(res, tpl)
    return out


def pattern_with_error(days: list[DaySeries], draws: int = 1000):
    """Orbit pattern and its scatter when whole days are resampled."""
    xx, xy = pattern_sums(days)
    pick = np.random.default_rng(0).integers(0, len(days), (draws, len(days)))
    again = np.linalg.solve(xx[pick].sum(1), xy[pick].sum(1)[..., None])[..., 0]
    return orbit_pattern(days), np.std(again, axis=0)


def analyse(series: dict[str, list[DaySeries]]) -> dict:
    result = {"satellites": {}, "days": sorted({str(s.day) for v in series.values() for s in v})}
    for sat in TARGETS:
        days = series[sat]
        res, total = [d.residual for d in days], [d.gr for d in days]
        controls = control_alphas(series, sat)
        spread = float(np.sqrt(np.mean(np.square(list(controls.values())))))
        (like, unlike), (like_err, unlike_err) = pattern_with_error(days)
        result["satellites"][sat] = {
            "radius_km": [min(d.radius.min() for d in days) / 1e3, max(d.radius.max() for d in days) / 1e3],
            "swing_ns": max(d.swing for d in days) * 1e9,
            "published_rms_ns": rms([d.published for d in days]) * 1e9,
            "residual_rms_ns": rms(res) * 1e9,
            "alpha_total": fit_alpha(res, total),
            "alpha_gravity": fit_alpha(res, [d.gr_grav for d in days]),
            "alpha_total_by_day": {str(d.day): fit_alpha([d.residual], [d.gr]) for d in days},
            "control_scatter_total": spread,
            "relativity_shaped_ps": [like * 1e12, like_err * 1e12],
            "not_relativity_shaped_ps": [unlike * 1e12, unlike_err * 1e12],
            "controls": controls,
        }
    pair = [result["satellites"][s]["alpha_gravity"] for s in TARGETS]
    result["alpha_gravity_mean"] = float(np.mean(pair))
    # Two satellites can agree by luck, so their gap alone is not a safe error.
    scatter = 2 * max(result["satellites"][s]["control_scatter_total"] for s in TARGETS)
    result["alpha_gravity_mean_error"] = float(np.hypot((pair[0] - pair[1]) / 2, scatter))
    quiet = [s for s, d in series.items() if rms([x.residual for x in d]) <= QUIET_RMS]
    k = np.array([bulge_coefficient(series[s]) for s in quiet])
    result["bulge"] = {
        "satellites": len(k),
        "mean": float(k.mean()),
        "standard_error": float(k.std(ddof=1) / np.sqrt(len(k))),
        "each": dict(zip(quiet, k.tolist())),
    }
    return result
