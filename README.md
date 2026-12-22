# Galileo redshift

[![Tests](https://github.com/Vinay25112001/galileo-redshift/actions/workflows/tests.yml/badge.svg)](https://github.com/Vinay25112001/galileo-redshift/actions/workflows/tests.yml)
[![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Vinay25112001/galileo-redshift/blob/main/try_it.ipynb)

**Check Einstein's theory yourself, with real satellite clocks.**

**[See it in 3D](https://vinay25112001.github.io/galileo-redshift/)**: follow the two satellites, compare time on other worlds, then fly a ship towards a black hole.

[![A black hole with a small ship nearby, from the 3D site](site/preview.jpg)](https://vinay25112001.github.io/galileo-redshift/)

Clocks run at different rates depending on gravity and speed. In 2014, a launch fault left two Galileo navigation satellites, E14 and E18, in oval orbits. As they fall towards Earth and climb away again, relativity says their clocks should slow down and speed up by about 766 billionths of a second. This project downloads the real clock data and checks.

![Clock readings on top of the prediction, with the difference below](results/clock_swing.png)

**Status:** early reproduction of a published test, using 36 days of data spread over a year. The physics is established. Clock temperature and magnetic effects are not yet budgeted.

## Try it

**In your browser, nothing to install:** [open the notebook in Colab](https://colab.research.google.com/github/Vinay25112001/galileo-redshift/blob/main/try_it.ipynb) and run the cells. It needs a Google account.

**On your computer,** with Python 3.11 or later and Git:

```bash
pip install git+https://github.com/Vinay25112001/galileo-redshift
galileo-redshift --days 3 --step 1    # quick look, about 31 MB
galileo-redshift                      # full year, about 370 MB
```

Results and figures go to a `results` folder. Downloads are condensed, so the full year keeps about 26 MB. Use `--start 2022-09-20` to choose other dates.

## Result so far

Data: every tenth day from 6 March 2022 to 19 February 2023.

| | E14 | E18 |
|---|---|---|
| Swing predicted by relativity, peak to peak | 766 ns | 768 ns |
| Left over after subtracting the prediction | 58 ps rms | 123 ps rms |
| Error locked to the Sun | 9 ± 6 ps | 150 ± 10 ps |
| **Deviation in the gravity part, after fitting that error** | **(−1.6 ± 2.9) × 10⁻⁵** | **(3.8 ± 4.0) × 10⁻⁵** |

A deviation of zero means exact agreement. **Both satellites agree with relativity, and with each other, to a few parts in 100,000.** The ± covers day-to-day scatter only.

**This does not match or improve on published work, although the numbers look similar.** [Delva et al.](https://arxiv.org/abs/1812.03711) reached (0.19 ± 2.48) × 10⁻⁵ and [Herrmann et al.](https://arxiv.org/abs/1812.09161) (4.5 ± 3.1) × 10⁻⁵. Their errors include temperature, magnetic fields and a check of the orbits with lasers. These do not.

### E18 has an error that follows the Sun

![Daily leftover for both satellites with a Sun-locked curve](results/sun.png)

In any one month, E18 seems to disagree with relativity by several parts in 10,000. Over a year that offset swings from one side of zero to the other in step with the Sun's direction. It also appears in a shape that relativity cannot produce. A real violation would stay constant.

### Earth's bulge shows up too

Earth's equatorial bulge changes these clocks by only about 0.1 ns. Across 21 satellites the effect appears at 1.02 ± 0.02 of the predicted size.

## Go deeper

- [docs/METHOD.md](docs/METHOD.md): the method, the checks, how the answer changed as data was added, and the known weaknesses. **Read it before quoting a number.**
- `results/result.json`: every number behind the figures.

## Help wanted

Questions and corrections are welcome as [issues](https://github.com/Vinay25112001/galileo-redshift/issues). The most useful additions:

1. **Laser ranging data**, to show whether E18's error is in its orbit or its clock.
2. **Temperature and magnetic-field effects** on the clocks.
3. **Other years**, to see whether the Sun-locked error persists.

To work on the code:

```bash
git clone https://github.com/Vinay25112001/galileo-redshift
cd galileo-redshift
pip install -e ".[dev]"
pytest
```

## Credits and licence

The test was first done by [Delva et al.](https://arxiv.org/abs/1812.03711) and [Herrmann et al.](https://arxiv.org/abs/1812.09161) in 2018. Please cite them for the physics. Orbits and clocks come from ESA's Navigation Support Office and are not redistributed here.

Built with help from Claude Code, an AI coding assistant. Code is under the [Apache License 2.0](LICENSE).
