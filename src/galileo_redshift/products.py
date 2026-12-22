"""Download and read ESA/ESOC multi-GNSS orbit (SP3) and clock (RINEX CLK) files.

Times are seconds since the start of each file's day, in GPS time.
"""
from __future__ import annotations

import gzip
import os
import urllib.request
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import numpy as np

BASE = "https://navigation-office.esa.int/products/gnss-products"
GPS_EPOCH = date(1980, 1, 6)


def file_names(day: date) -> tuple[str, str]:
    stem = f"ESA0MGNFIN_{day:%Y%j}0000_01D"
    return f"{stem}_05M_ORB.SP3.gz", f"{stem}_30S_CLK.CLK.gz"


def download(day: date, folder: Path) -> list[Path]:
    """Fetch one day's orbit and clock files, skipping any already present."""
    folder.mkdir(parents=True, exist_ok=True)
    week = (day - GPS_EPOCH).days // 7
    paths = []
    for name in file_names(day):
        path = folder / name
        if not path.exists():
            part = path.with_suffix(".part")
            with urllib.request.urlopen(f"{BASE}/{week}/{name}", timeout=120) as r:
                part.write_bytes(r.read())
            with gzip.open(part) as f:  # a truncated file raises here
                while f.read(1 << 20):
                    pass
            os.replace(part, path)
        paths.append(path)
    return paths


@dataclass
class SatelliteDay:
    sat: str
    day: date
    t_orbit: np.ndarray  # s
    r_ecef: np.ndarray  # m, shape (n, 3)
    t_clock: np.ndarray  # s
    clock: np.ndarray  # s, as published


def _seconds(day: date, f: list[str]) -> float:
    days = (date(int(f[0]), int(f[1]), int(f[2])) - day).days
    return days * 86400 + int(f[3]) * 3600 + int(f[4]) * 60 + float(f[5])


def read_sp3(path: Path, day: date) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    """Return Galileo positions as {sat: (t, r_ecef in metres)}."""
    t = None
    out: dict[str, tuple[list, list]] = {}
    with gzip.open(path, "rt", encoding="ascii") as f:
        for line in f:
            if line.startswith("*"):
                t = _seconds(day, line[1:].split())
            elif line.startswith("PE"):
                xyz = [float(line[4 + 14 * i : 18 + 14 * i]) * 1e3 for i in range(3)]
                if any(xyz):  # SP3 marks a missing position with zeros
                    ts, rs = out.setdefault(line[1:4], ([], []))
                    ts.append(t)
                    rs.append(xyz)
    return {s: (np.array(a), np.array(b)) for s, (a, b) in out.items()}


def read_clk(path: Path, day: date) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    """Return Galileo satellite clocks as {sat: (t, bias in seconds)}."""
    out: dict[str, tuple[list, list]] = {}
    with gzip.open(path, "rt", encoding="ascii") as f:
        for line in f:
            if line.startswith("AS E"):
                p = line.split()
                ts, cs = out.setdefault(p[1], ([], []))
                ts.append(_seconds(day, p[2:8]))
                cs.append(float(p[9]))
    return {s: (np.array(a), np.array(b)) for s, (a, b) in out.items()}


def load_day(day: date, folder: Path) -> dict[str, SatelliteDay]:
    sp3, clk = (folder / n for n in file_names(day))
    orbits, clocks = read_sp3(sp3, day), read_clk(clk, day)
    return {
        s: SatelliteDay(s, day, *orbits[s], *clocks[s])
        for s in sorted(orbits.keys() & clocks.keys())
    }


FIELDS = ("t_orbit", "r_ecef", "t_clock", "clock")


def get_day(day: date, folder: Path, keep_raw: bool = False) -> dict[str, SatelliteDay]:
    """Load one day, downloading it if needed.

    The Galileo part is cached (about 1 MB) and the raw files (about 10 MB) are
    then deleted, unless keep_raw is set.
    """
    cache = folder / "cache" / f"{day}.npz"
    if not cache.exists():
        raw = download(day, folder / "raw")
        loaded = load_day(day, folder / "raw")
        cache.parent.mkdir(parents=True, exist_ok=True)
        part = cache.with_name(f"{day}.part.npz")
        np.savez_compressed(part, **{f"{s}_{f}": getattr(d, f) for s, d in loaded.items() for f in FIELDS})
        os.replace(part, cache)
        if not keep_raw:
            for path in raw:
                path.unlink()
    with np.load(cache) as z:
        sats = sorted({k[:3] for k in z.files})
        return {s: SatelliteDay(s, day, *(z[f"{s}_{f}"] for f in FIELDS)) for s in sats}
