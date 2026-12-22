# Method, checks and limits

## The published clocks are not raw

Analysis centres remove the main periodic relativistic term, −2 **r·v**/c², before releasing clock files. Herrmann et al. state that ESA's processing did this for the data they used. The files used here behave the same way: the published E14 clock varies by under 1 ns, not 765 ns.

The code puts that term back, then compares the result with its own prediction. So the plotted swing includes a term computed from the orbit. The evidence is in the residual: if relativity were wrong by a fraction α, ESA's correction would have left α × 765 ns behind.

## Prediction

The clock rate −(U + v²/2)/c² is integrated along the published orbit. U includes Earth's J2 bulge. Positions are given every 5 minutes and interpolated with a 9th-degree spline.

## Fit

Each day has its own clock offset and drift. One deviation α is shared across days.

- `alpha_total` scales the whole effect.
- `alpha_gravity` scales the gravitational part and takes the velocity part as exact. It is twice `alpha_total`, because the two parts vary equally on an ideal orbit. Compare this one with the published values.

## Two shapes of leftover

A violation of relativity could only leave a signal shaped like the relativistic term. The code also fits a second once-per-orbit shape, following the satellite's distance, which relativity cannot produce. Anything there is an orbit or clock error.

## The Sun-locked error

An error that points at the Sun repeats every orbit with its peak fixed relative to the Sun. It should appear in both shapes, a quarter-turn apart, and go round once a year:

- shaped like relativity: K cos β sin(a + lag)
- not possible from relativity: K cos β cos(a + lag)

Here a is the Sun's angle from the orbit's closest point and β its height above the orbit plane. One size K and one lag have to explain both shapes. A constant is fitted alongside, and that constant is where a violation would show.

![Daily leftover for both satellites with a Sun-locked curve](../results/sun.png)

| | E14 | E18 |
|---|---|---|
| Size K | 9 ± 6 ps | 150 ± 10 ps |
| Lag | not meaningful | −16° |
| Constant, shaped like relativity | −3 ± 5 ps | 7 ± 8 ps |
| Constant, not possible from relativity | −7 ± 5 ps | 7 ± 8 ps |
| Day-to-day scatter, before and after | 32 to 32 ps | 108 to 45 ps |

In distance, 150 ps is about 4.5 cm.

**The cause is still open.** It could be mismodelled sunlight pressure on the orbit, or the Sun warming the clock. The two satellites are near-identical and share an orbit plane, so an orbit error might be expected in both. Seeing it only in E18 hints at that satellite's clock, but this is an inference. Laser ranging would decide it, because it measures distance without using the clock.

## Uncertainty

Errors come from resampling whole days. They cover day-to-day scatter, not constant effects of temperature or magnetic field. Fitting the same signal shapes to 12 control satellites gives a scatter of 0.1 × 10⁻⁴ in `alpha_total`, similar in size.

![Fitted deviation of E14 and E18 beside the control satellites](../results/controls.png)

## How the answer changed

| Data | E14 `alpha_total` | E18 `alpha_total` | What it seemed to show |
|---|---|---|---|
| 3 days | −1.6 × 10⁻⁴ | −1.6 × 10⁻⁴ | one error shared by both satellites (wrong) |
| 30 days in a row | −0.4 × 10⁻⁴ | −2.8 × 10⁻⁴ | E18 far from zero |
| 36 days over a year | −0.1 × 10⁻⁴ | 0.2 × 10⁻⁴ | E18's error follows the Sun and averages out |

These values are before the Sun fit. The Sun-locked pattern was predicted before the year of data was compared with it. The lag was added afterwards, to fit E18 better.

## Checks

| Check | Outcome |
|---|---|
| Swing against the textbook formula 4e√(GMa)/c² | agrees to 1 part in 10,000 |
| Prediction against a separate orbit integration, with and without the bulge | within 1 ps |
| Simulated clock with a deviation of 10⁻³ or −2 × 10⁻⁴ | recovered within 2 × 10⁻⁶ |
| Simulated orbit error against simulated violation | separated to within 2 ps |
| Sun direction at solstices and equinox | within 0.2° |
| Simulated Sun-locked error plus a constant | both recovered within their errors |
| Orbit interpolation, dropping every other E14 position | clock term changes by 0.2 ps |
| Bulge effect in 21 satellites | 1.02 ± 0.02 of prediction |

The bulge average leaves out satellites with unstable clocks. The 0.3 ns cut was chosen after seeing the first three days. The ± treats satellites as independent, which is only partly true.

## Not done yet

- Satellite laser ranging, used by both published teams to bound orbit error. It would also settle the cause of E18's error.
- Temperature and magnetic-field effects on the clocks, which both teams budgeted.
- Tides from the Moon and Sun, estimated at a few picoseconds.
- Which clock type each satellite was using on these dates.
