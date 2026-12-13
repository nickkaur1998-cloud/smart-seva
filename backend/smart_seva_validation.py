"""Strict input validation helpers used by the Smart Seva backend."""

import math


def finite_number(value, *, minimum=None, maximum=None, field="Value"):
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError(f"{field} must be a valid number.") from exc
    if not math.isfinite(number):
        raise ValueError(f"{field} must be a finite number.")
    if minimum is not None and number < minimum:
        raise ValueError(f"{field} must be at least {minimum}.")
    if maximum is not None and number > maximum:
        raise ValueError(f"{field} must be no more than {maximum}.")
    return number
