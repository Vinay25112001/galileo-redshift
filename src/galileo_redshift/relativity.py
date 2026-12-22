"""What general relativity predicts for a clock on a given orbit.

To order 1/c^2 a satellite clock runs, relative to coordinate time, at

    d(tau)/dt - 1 = -(U + v^2/2) / c^2 ,   U = GM/r + (Earth's J2 term) > 0.

Constant parts of this rate cannot be told apart from the clock's own unknown
frequency offset. Only the part that varies round the orbit is testable.
"""
from __future__ import annotations

import numpy as np
from scipy.interpolate import make_interp_spline

C = 299_792_458.0  # m/s
GM = 3.986004418e14  # m^3/s^2
J2 = 1.08262668e-3
A_E = 6_378_136.6  # m
OMEGA_E = 7.2921150e-5  # rad/s


def inertial_state(t_nodes, r_ecef, t):
    """Interpolate an Earth-fixed orbit to times t; return inertial r and v.

    The axes are fixed in space but arbitrarily oriented about z. Only r, v^2,
    r.v and z enter below, so the orientation does not matter. Precession and
    polar motion are ignored.
    """
    a = OMEGA_E * np.asarray(t_nodes)
    c, s = np.cos(a), np.sin(a)
    x, y, z = np.asarray(r_ecef).T
    spline = make_interp_spline(t_nodes, np.column_stack([c * x - s * y, s * x + c * y, z]), k=9)
    return spline(t), spline.derivative()(t)


def potential(r, j2: bool = True):
    d = np.linalg.norm(r, axis=1)
    u = GM / d
    if j2:
        u = u * (1 + J2 * (A_E / d) ** 2 * (1 - 3 * (r[:, 2] / d) ** 2) / 2)
    return u


def conventional_term(r, v):
    """Periodic term -2 r.v/c^2 that analysis centres remove from clock products."""
    return -2 * np.einsum("ij,ij->i", r, v) / C**2


def _integrate(t, y):
    return make_interp_spline(t, y, k=5).antiderivative()(t)


def predicted_shift(t, r, v, j2: bool = True):
    """Return (gravitational, velocity) clock shifts in seconds, integrated over t."""
    return (
        _integrate(t, -potential(r, j2) / C**2),
        _integrate(t, -np.einsum("ij,ij->i", v, v) / (2 * C**2)),
    )
