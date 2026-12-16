"""Small, dependency-free statistical helpers used by the decision-support engine.

Only the Python standard library is used so results are deterministic and easy to audit.
"""

from __future__ import annotations

import math
from statistics import NormalDist


def two_sided_z(confidence_level: float = 0.95, comparisons: int = 1) -> float:
    """Return the two-sided z critical value, Bonferroni-adjusted for `comparisons` tests."""
    if not 0.0 < confidence_level < 1.0:
        raise ValueError("confidence_level must be between 0 and 1 (exclusive).")
    comparisons = max(1, int(comparisons))
    alpha = (1.0 - confidence_level) / comparisons
    return NormalDist().inv_cdf(1.0 - alpha / 2.0)


def wilson_interval(successes: int, trials: int, z: float = 1.959963984540054) -> tuple[float, float]:
    """Wilson score interval for a binomial proportion.

    Preferred over the normal approximation because it remains well-behaved for rare
    events (fraud rates far below 1%) and small counts.
    """
    if trials <= 0:
        raise ValueError("trials must be positive.")
    if successes < 0 or successes > trials:
        raise ValueError("successes must be within [0, trials].")

    p_hat = successes / trials
    z2 = z * z
    denominator = 1.0 + z2 / trials
    center = (p_hat + z2 / (2.0 * trials)) / denominator
    margin = (z * math.sqrt(p_hat * (1.0 - p_hat) / trials + z2 / (4.0 * trials * trials))) / denominator
    return max(0.0, center - margin), min(1.0, center + margin)
