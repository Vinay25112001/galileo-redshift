"""The figures used in the README."""
from __future__ import annotations

import matplotlib

matplotlib.use("Agg")
import matplotlib.dates
import matplotlib.pyplot as plt
import numpy as np

INK, MUTED, GRID, AXIS = "#191919", "#666666", "#e7e7e7", "#c2c2c2"
COLOR = {"E14": "#257de0", "E18": "#f47230"}


def _style(ax):
    ax.spines[["top", "right"]].set_visible(False)
    ax.spines[["left", "bottom"]].set_color(AXIS)
    ax.tick_params(colors=MUTED, length=0)
    ax.grid(axis="y", color=GRID, lw=0.8)
    ax.set_axisbelow(True)


def swing(series, path):
    """One day per satellite: the clock against GR, then the difference."""
    fig, axes = plt.subplots(2, 2, figsize=(10, 6), sharex=True, sharey="row", height_ratios=[2, 1], layout="constrained")
    for (top, low), sat in zip(axes.T, COLOR):
        d = series[sat][len(series[sat]) // 2]
        h = d.t / 3600
        top.plot(h[::40], d.physical[::40] * 1e9, "o", ms=5, color=COLOR[sat], label="Satellite clock")
        top.plot(h, d.gr * 1e9, color=INK, lw=1.5, label="Einstein's prediction")
        top.set_title(f"{sat}, {d.day}", loc="left", color=INK, fontsize=11)
        top.legend(frameon=False, labelcolor=MUTED, loc="upper right", fontsize=9)
        low.plot(h, d.residual * 1e12, color=COLOR[sat], lw=1.2)
        low.axhline(0, color=AXIS, lw=1)
        low.set_xlabel("Hours, GPS time", color=MUTED)
        low.set_xticks(range(0, 25, 6))
        _style(top)
        _style(low)
    lim = 1.75 * max(np.abs(series[s][len(series[s]) // 2].gr).max() for s in COLOR) * 1e9
    axes[0, 0].set_ylim(-lim / 1.5, lim)
    axes[0, 0].set_ylabel("Clock shift (nanoseconds)", color=MUTED)
    axes[1, 0].set_ylabel("Clock minus prediction\n(picoseconds)", color=MUTED)
    fig.suptitle("Two satellite clocks speed up and slow down as Einstein predicted", x=0.01, ha="left", color=INK, fontsize=14)
    fig.savefig(path, dpi=160)
    plt.close(fig)


def controls(result, path):
    """Fitted deviation for E14 and E18 beside satellites with nothing to find."""
    fig, ax = plt.subplots(figsize=(10, 3.2), layout="constrained")
    for y, sat in enumerate(("E18", "E14")):
        r = result["satellites"][sat]
        c = np.array(list(r["controls"].values())) * 1e4
        ax.plot(c, np.full(len(c), y), "o", ms=8, color="#9c9c9c", mec="white", mew=1.5,
                label="Control satellites" if y else None)
        ax.plot(r["alpha_total"] * 1e4, y, "D", ms=11, color=COLOR[sat], mec="white", mew=1.5, label=sat)
    ax.axvline(0, color=INK, lw=1)
    ax.set_yticks([0, 1], ["Using E18's\nsignal shape", "Using E14's\nsignal shape"])
    ax.set_ylim(-0.6, 1.6)
    ax.set_xlabel("Deviation from general relativity (parts in 10,000). Zero is an exact match.", color=MUTED)
    ax.set_title("E14 and E18 beside satellites that carry no such signal", loc="left", color=INK)
    _style(ax)
    ax.grid(False)
    ax.grid(axis="x", color=GRID, lw=0.8)
    handles, labels = ax.get_legend_handles_labels()
    order = [labels.index(x) for x in ("E14", "E18", "Control satellites")]
    ax.legend([handles[i] for i in order], [labels[i] for i in order], frameon=False, labelcolor=MUTED, loc="center left", bbox_to_anchor=(1, 0.5))
    fig.savefig(path, dpi=160)
    plt.close(fig)


def daily(result, path):
    """The fitted deviation one day at a time."""
    fig, ax = plt.subplots(figsize=(10, 3.8), layout="constrained")
    ax.axhline(0, color=INK, lw=1)
    for sat, color in COLOR.items():
        by_day = result["satellites"][sat]["alpha_total_by_day"]
        x = np.array(list(by_day), dtype="datetime64[D]")
        y = np.array(list(by_day.values())) * 1e4
        ax.plot(x, y, "o-", ms=8, lw=2, color=color, mec="white", mew=1.5, label=sat)
        ax.annotate(sat, (x[-1], y[-1]), xytext=(10, 0), textcoords="offset points", va="center", color=INK)
    ax.xaxis.set_major_formatter(matplotlib.dates.DateFormatter("%d %b"))
    ax.set_ylabel("Deviation (parts in 10,000)", color=MUTED)
    ax.set_title("Fitted deviation from general relativity, day by day", loc="left", color=INK)
    ax.legend(frameon=False, labelcolor=MUTED, loc="upper center", ncols=2, bbox_to_anchor=(0.5, -0.12))
    _style(ax)
    fig.savefig(path, dpi=160)
    plt.close(fig)


def sun(result, path):
    """Daily leftover in both shapes, with the shared Sun-driven curve."""
    fig, axes = plt.subplots(2, 2, figsize=(10, 6), sharex=True, sharey=True, layout="constrained")
    names = ("shaped like relativity", "not possible from relativity")
    for col, (sat, color) in enumerate(COLOR.items()):
        x = np.array(result[sat]["days"], dtype="datetime64[D]")
        y, model = np.array(result[sat]["daily_ps"]), np.array(result[sat]["model_ps"])
        for row, name in enumerate(names):
            ax = axes[row, col]
            ax.axhline(0, color=AXIS, lw=1)
            ax.plot(x, y[:, row], "o", ms=8, color=color, mec="white", mew=1.5, label="Each day")
            ax.plot(x, model[:, row], color=INK, lw=2, label="Error locked to the Sun")
            ax.set_title(f"{sat}: {name}", loc="left", color=INK, fontsize=11)
            ax.xaxis.set_major_locator(matplotlib.dates.MonthLocator(interval=3))
            ax.xaxis.set_major_formatter(matplotlib.dates.DateFormatter("%b %Y"))
            _style(ax)
    for ax in axes[:, 0]:
        ax.set_ylabel("Leftover (picoseconds)", color=MUTED)
    axes[0, 0].legend(frameon=False, labelcolor=MUTED, loc="upper left", fontsize=9)
    fig.suptitle("E18's leftover follows the Sun through the year", x=0.01, ha="left", color=INK, fontsize=14)
    fig.savefig(path, dpi=160)
    plt.close(fig)
