"""galileo-redshift: download the data, run the test, write results and figures."""
from __future__ import annotations

import argparse
import json
from datetime import date, timedelta
from pathlib import Path

from . import plots
from .analysis import TARGETS, analyse, load, sun_result


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--start", type=date.fromisoformat, default=date(2022, 3, 6))
    p.add_argument("--days", type=int, default=36, help="how many days to use")
    p.add_argument("--step", type=int, default=10, help="days between the days used")
    p.add_argument("--data", type=Path, default=Path("data"))
    p.add_argument("--out", type=Path, default=Path("results"))
    p.add_argument("--keep-raw", action="store_true", help="keep the ESA files after reading them")
    a = p.parse_args(argv)

    days = [a.start + timedelta(i * a.step) for i in range(a.days)]
    series = load(days, a.data, a.keep_raw)
    if missing := [s for s in TARGETS if s not in series]:
        p.error(f"no usable data for {', '.join(missing)} on these days")
    result = analyse(series)

    if (days[-1] - days[0]).days >= 300 and len(days) >= 20:
        result["sun"] = sun_result(series, a.data)

    a.out.mkdir(parents=True, exist_ok=True)
    (a.out / "result.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    plots.swing(series, a.out / "clock_swing.png")
    plots.daily(result, a.out / "daily.png")
    if "sun" in result:
        plots.sun(result["sun"], a.out / "sun.png")
    plots.controls(result, a.out / "controls.png")

    for sat, r in result["satellites"].items():
        print(f"{sat}: swing {r['swing_ns']:.1f} ns, residual {r['residual_rms_ns'] * 1e3:.0f} ps rms, "
              f"alpha_total {r['alpha_total'] * 1e4:+.2f}e-4 (control scatter {r['control_scatter_total'] * 1e4:.2f}e-4), "
              f"alpha_gravity {r['alpha_gravity'] * 1e4:+.2f}e-4")
        (a, da), (b, db) = r["relativity_shaped_ps"], r["not_relativity_shaped_ps"]
        print(f"     leftover: {a:+.0f} +/- {da:.0f} ps shaped like relativity, {b:+.0f} +/- {db:.0f} ps that relativity cannot make")
    print(f"Both: alpha_gravity = ({result['alpha_gravity_mean'] * 1e4:+.1f} +/- {result['alpha_gravity_mean_error'] * 1e4:.1f}) x 1e-4")
    if "sun" not in result:
        print("      Too few days to separate an error that follows the Sun, which can look like a deviation. The full year does that.")
    for sat, s in result.get("sun", {}).items():
        print(f"{sat} with the Sun-driven error fitted ({s['sun_ps']:.0f} +/- {s['sun_ps_error']:.0f} ps): "
              f"alpha_gravity = ({s['alpha_gravity'] * 1e5:+.1f} +/- {s['alpha_gravity_error'] * 1e5:.1f}) x 1e-5")
    b = result["bulge"]
    print(f"Earth-bulge effect: {b['mean']:.2f} +/- {b['standard_error']:.2f} of the predicted size, {b['satellites']} satellites")


if __name__ == "__main__":
    main()
