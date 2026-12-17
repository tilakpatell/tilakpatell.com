"""Rock: what time did to bare rock: scanned kit pieces and land faces.

Empty form. The rock builder fills in effect(). Read effects/__init__.py
for what comes in (Causes) and what goes out (Result).
"""
from . import Layer, Node, Result  # noqa: F401

# The sample spacing this kind needs, metres (ours). Finer detail than this
# goes into MaterialX nodes (Node), not into the sample grid.
FINENESS_M = 0.01


def effect(c, age):
    """Causes c, age 0..1 -> Result. Empty until the rock builder fills it."""
    return Result()
