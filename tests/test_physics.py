"""Checks against orbits and clocks whose answers are known in advance."""
import gzip
from datetime import date

import numpy as np
import pytest
from scipy.integrate import solve_ivp

from galileo_redshift import products
from galileo_redshift.fit import fit_alpha, orbit_pattern, prepare
from galileo_redshift.products import SatelliteDay
from galileo_redshift.relativity import (
    A_E, C, GM, J2, OMEGA_E, conventional_term, inertial_state, potential, predicted_shift,
)

A, E, INC = 27_977_600.0, 0.162, np.radians(50)
NODES = np.arange(0, 86401, 300.0)
T = np.arange(0, 86400, 30.0)


def accel(r, j2):
    d = np.linalg.norm(r)
    a = -GM * r / d**3
    if j2:
        zz = 5 * (r[2] / d) ** 2
        a = a - 1.5 * J2 * GM * A_E**2 / d**5 * r * np.array([1 - zz, 1 - zz, 3 - zz])
    return a


def orbit(j2):
    """Integrate an E14-like orbit together with its proper-time deficit."""
    rp, vp = A * (1 - E), np.sqrt(GM / A * (1 + E) / (1 - E))
    start = [rp, 0, 0, 0, vp * np.cos(INC), vp * np.sin(INC), 0]

    def f(_, y):
        r, v = y[:3], y[3:6]
        u = potential(r[None], j2)[0]
        return [*v, *accel(r, j2), -(u + v @ v / 2) / C**2 * 1e10]

    return solve_ivp(f, (0, 86400), start, method="DOP853", rtol=1e-12, atol=1e-6, dense_output=True)


def to_ecef(t, r):
    c, s = np.cos(OMEGA_E * t), np.sin(OMEGA_E * t)
    return np.column_stack([c * r[:, 0] + s * r[:, 1], -s * r[:, 0] + c * r[:, 1], r[:, 2]])


@pytest.fixture(scope="module", params=[False, True], ids=["kepler", "with_bulge"])
def case(request):
    sol = orbit(request.param)
    return request.param, sol, to_ecef(NODES, sol.sol(NODES)[:3].T)


def line_free(y):
    return y - np.polyval(np.polyfit(T / 43200 - 1, y, 1), T / 43200 - 1)


def test_orbit_interpolation(case):
    _, sol, ecef = case
    r, v = inertial_state(NODES, ecef, T)
    true = sol.sol(T)
    assert np.abs(r - true[:3].T).max() < 0.02  # m
    # velocity error expressed as clock error
    assert np.abs(conventional_term(r, v) - conventional_term(true[:3].T, true[3:6].T)).max() < 1e-12


def test_predicted_shift_matches_independent_integration(case):
    j2, sol, ecef = case
    r, v = inertial_state(NODES, ecef, T)
    got = sum(predicted_shift(T, r, v, j2))
    assert np.ptp(line_free(got - sol.sol(T)[6] * 1e-10)) < 1e-12  # s


def test_conventional_term_is_the_whole_effect_only_without_the_bulge(case):
    j2, _, ecef = case
    r, v = inertial_state(NODES, ecef, T)
    gap = np.ptp(line_free(sum(predicted_shift(T, r, v, j2)) - conventional_term(r, v)))
    assert (50e-12 < gap < 300e-12) if j2 else gap < 1e-12


def test_swing_matches_textbook_formula():
    r, v = inertial_state(NODES, to_ecef(NODES, orbit(False).sol(NODES)[:3].T), T)
    assert np.ptp(conventional_term(r, v)) == pytest.approx(4 * E * np.sqrt(GM * A) / C**2, rel=1e-4)


@pytest.mark.parametrize("alpha", [0.0, 1e-3, -2e-4])
def test_recovers_known_violation(case, alpha):
    """Build a published-style clock from GR times (1 + alpha) and get alpha back."""
    j2, sol, ecef = case
    r, v = inertial_state(NODES, ecef, T)
    clock = (1 + alpha) * sol.sol(T)[6] * 1e-10 - conventional_term(r, v) + 1.7e-3 - 4e-10 * T
    p = prepare(SatelliteDay("E14", date(2022, 3, 6), NODES, ecef, T, clock), j2)
    assert fit_alpha([p.residual], [p.gr]) == pytest.approx(alpha, abs=2e-6)
    assert fit_alpha([p.residual], [p.gr_grav]) == pytest.approx(2 * alpha, abs=6e-6)


def test_orbit_pattern_separates_violation_from_orbit_error(case):
    j2, sol, ecef = case
    r, v = inertial_state(NODES, ecef, T)
    gr = sol.sol(T)[6] * 1e-10
    d = np.linalg.norm(r, axis=1)
    error = 80e-12 * (d - d.mean()) / (np.ptp(d) / 2)  # follows distance, not relativity
    violation = 1e-4 * gr
    for extra, like, unlike in ((violation, 1e-4 * 381e-9, 0), (error, 0, 80e-12)):
        p = prepare(SatelliteDay("E14", date(2022, 3, 6), NODES, ecef, T, gr + extra - conventional_term(r, v)), j2)
        assert orbit_pattern([p]) == pytest.approx((like, unlike), abs=2e-12)


def test_readers(tmp_path):
    day = date(2022, 3, 6)
    sp3, clk = products.file_names(day)
    assert sp3 == "ESA0MGNFIN_20220650000_01D_05M_ORB.SP3.gz"
    with gzip.open(tmp_path / sp3, "wt") as f:
        f.write("*  2022  3  6  0  5  0.00000000\n"
                "PE14 -28638.726800    799.752610   3955.575716  -1767.965049\n"
                "PE18      0.000000      0.000000      0.000000 999999.999999\n"
                "PG22  -5114.884161  15563.921091  21274.789863    223.088980\n"
                "*  2022  3  7  0  0  0.00000000\n"
                "PE14 -28342.289063    716.057722   4747.976158  -1767.969053\n")
    with gzip.open(tmp_path / clk, "wt") as f:
        f.write("AS E14  2022  3  6  0  0 30.000000  1   -0.176796545372E-02\n"
                "AR ESOC 2022  3  6  0  0 30.000000  1    0.100000000000E-02\n")
    d = products.load_day(day, tmp_path)
    assert list(d) == ["E14"]
    assert d["E14"].t_orbit.tolist() == [300, 86400]
    assert d["E14"].r_ecef[0].tolist() == pytest.approx([-28638726.8, 799752.61, 3955575.716])
    assert d["E14"].t_clock.tolist() == [30]
    assert d["E14"].clock[0] == pytest.approx(-0.176796545372e-2, abs=1e-18)
    # the cache must give back exactly what was read, and clear the raw files
    (tmp_path / "raw").mkdir()
    for name in (sp3, clk):
        (tmp_path / name).rename(tmp_path / "raw" / name)
    for _ in range(2):
        again = products.get_day(day, tmp_path)["E14"]
        assert np.array_equal(again.clock, d["E14"].clock)
        assert np.array_equal(again.r_ecef, d["E14"].r_ecef)
    assert not list((tmp_path / "raw").iterdir())
