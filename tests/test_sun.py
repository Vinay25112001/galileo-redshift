from datetime import date, timedelta
from types import SimpleNamespace

import numpy as np
import pytest

from galileo_redshift import sun
from galileo_redshift.products import SatelliteDay
from galileo_redshift.relativity import GM, OMEGA_E


@pytest.mark.parametrize("day, declination", [
    (date(2022, 3, 20), 0.0), (date(2022, 6, 21), 23.44), (date(2022, 12, 21), -23.44)])
def test_sun_declination(day, declination):
    s = sun.sun_direction(day)
    assert np.linalg.norm(s) == pytest.approx(1)
    assert np.degrees(np.arcsin(s[2])) == pytest.approx(declination, abs=0.2)


def test_sun_is_over_greenwich_near_noon():
    """At 12h UT the Sun is within the equation of time (4 degrees) of longitude 0."""
    for m in range(1, 13):
        s = sun.sun_direction(date(2022, m, 10))
        lon = np.degrees(np.arctan2(s[1], s[0])) - np.degrees(OMEGA_E * 43200)
        assert abs((lon + 180) % 360 - 180) < 4.5


def test_sun_angles_for_an_orbit_with_known_perigee():
    """Put perigee at the Sun's longitude in an equatorial orbit: angle must be 0."""
    day = date(2022, 3, 20)
    s = sun.sun_direction(day)
    a, e = 28e6, 0.16
    t = np.arange(0, 86401, 300.0)
    m = np.sqrt(GM / a**3) * (t - 43200)
    ecc = m.copy()
    for _ in range(50):
        ecc = m + e * np.sin(ecc)
    f = 2 * np.arctan2(np.sqrt(1 + e) * np.sin(ecc / 2), np.sqrt(1 - e) * np.cos(ecc / 2))
    for offset in (0.0, 1.0, -2.0):  # perigee moved back by this much, so the Sun is ahead
        lon = f + np.arctan2(s[1], s[0]) - offset - OMEGA_E * t
        r = a * (1 - e * np.cos(ecc))
        ecef = np.column_stack([r * np.cos(lon), r * np.sin(lon), 0 * r])
        b, angle = sun.sun_angles(SatelliteDay("E14", day, t, ecef, t, t))
        assert angle == pytest.approx(offset, abs=1e-4)
        assert b == pytest.approx(np.arcsin(s[2]), abs=1e-4)


def test_fit_separates_constant_from_sun_term(monkeypatch):
    rng = np.random.default_rng(1)
    a = np.linspace(-2, 4, 36)
    b = 0.5 * np.sin(a)
    like = 20 + 150 * np.cos(b) * np.sin(a - 0.3) + rng.normal(0, 30, 36)
    unlike = 150 * np.cos(b) * np.cos(a - 0.3) + rng.normal(0, 30, 36)
    days = [SimpleNamespace(day=date(2022, 3, 6) + timedelta(10 * i), swing=765e-9, i=i) for i in range(36)]
    monkeypatch.setattr(sun, "orbit_pattern", lambda s: (like[s[0].i] * 1e-12, unlike[s[0].i] * 1e-12))
    r = sun.fit_sun(days, list(zip(b, a)), draws=300)
    assert r["sun_ps"] == pytest.approx(150, abs=20)
    assert np.radians(r["lag_deg"]) == pytest.approx(-0.3, abs=0.12)
    (c, dc), (u, du) = r["constant_ps"]
    assert abs(c - 20) < 3 * dc and abs(u) < 3 * du and 3 < dc < 9
