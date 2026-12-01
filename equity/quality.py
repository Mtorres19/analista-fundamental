"""Accounting-quality signals from the annual statements we already download: Piotroski F, Altman Z'', accruals,
cash conversion and leverage, rolled into one traffic light (good / warn / bad).

Annual figures only (last two fiscal years), so every test compares like with like. A test whose inputs are
missing is skipped and the score says out of how many it was taken.
"""

from __future__ import annotations

from equity.data import Financials


def _get(f: Financials, k: str, back: int = 0) -> float | None:
    v = f.items.get(k, [])
    return v[-1 - back] if len(v) > back else None


def _liabilities(f: Financials, back: int = 0) -> float | None:
    tl = _get(f, "liabilities", back)
    if tl is None and (a := _get(f, "assets", back)) is not None and (e := _get(f, "equity", back)) is not None:
        tl = a - e
    return tl


def _div(a: float | None, b: float | None) -> float | None:
    return a / b if a is not None and b else None


def piotroski(f: Financials) -> tuple[int, int]:
    """(points, tests taken) out of nine yes/no tests on profitability, leverage and efficiency, this year vs last."""
    g = lambda k, b=0: _get(f, k, b)
    roa = lambda b: _div(g("net_income", b), g("assets", b))
    lev = lambda b: _div(g("debt", b), g("assets", b))
    cur = lambda b: _div(g("assets_current", b), g("liabilities_current", b))
    gm = lambda b: _div(g("gross_profit", b), g("revenue", b))
    turn = lambda b: _div(g("revenue", b), g("assets", b))
    pair = lambda fn: (fn(0), fn(1))
    tests = [
        (roa(0),), (g("cfo"),),
        pair(roa), (g("cfo"), g("net_income")),
        pair(lev), pair(cur), (g("shares"), g("shares", 1)), pair(gm), pair(turn),
    ]
    checks = [
        lambda a: a > 0, lambda a: a > 0,
        lambda a, b: a > b, lambda a, b: a > b,
        lambda a, b: a <= b, lambda a, b: a > b, lambda a, b: a <= b * 1.01, lambda a, b: a > b, lambda a, b: a > b,
    ]
    taken = [(c, t) for c, t in zip(checks, tests) if all(v is not None for v in t)]
    return sum(bool(c(*t)) for c, t in taken), len(taken)


def altman_z2(f: Financials) -> float | None:
    """Altman Z'' (non-manufacturers and emerging markets): above 2.6 safe, 1.1 to 2.6 gray, under 1.1 distress."""
    ta, tl = _get(f, "assets"), _liabilities(f)
    parts = [_get(f, "assets_current"), _get(f, "liabilities_current"), _get(f, "retained_earnings"), _get(f, "ebit"), _get(f, "equity")]
    if not ta or not tl or any(p is None for p in parts):
        return None
    ca, cl, re, ebit, eq = parts
    return 6.56 * (ca - cl) / ta + 3.26 * re / ta + 6.72 * ebit / ta + 1.05 * eq / tl


def quality(f: Financials) -> dict:
    """Scores, their readings and the overall light; the light and reasons drive the ficha and the verdict gate."""
    p, n = piotroski(f)
    z = altman_z2(f)
    ta = [a for a in (_get(f, "assets"), _get(f, "assets", 1)) if a]
    ni, cfo = _get(f, "net_income"), _get(f, "cfo")
    accruals = (ni - cfo) / (sum(ta) / len(ta)) if ni is not None and cfo is not None and ta else None
    fcf = [c - k for c, k in zip(f.items["cfo"][-3:], f.items["capex"][-3:]) if c is not None and k is not None]
    nis = [x for x in f.items["net_income"][-3:] if x is not None]
    conversion = sum(fcf) / sum(nis) if fcf and nis and sum(nis) > 0 else None
    ebitda = (_get(f, "ebit") or 0.0) + (_get(f, "da") or 0.0)
    net_debt = (_get(f, "debt") or 0.0) + (_get(f, "debt_current") or 0.0) - (_get(f, "cash") or 0.0)
    leverage = net_debt / ebitda if ebitda > 0 else None

    bad, warn = [], []
    if n >= 6:
        (bad if p <= 3 else warn if p <= 5 else []).append(f"Piotroski {p} de {n}")
    if z is not None and z < 2.6:
        (bad if z < 1.1 else warn).append(f"Altman Z'' {z:.1f} ({'peligro' if z < 1.1 else 'zona gris'})")
    if accruals is not None:
        (bad if accruals > 0.10 else warn if accruals > 0.05 else []).append(f"devengos {accruals:.0%} de los activos")
    if conversion is not None:
        (bad if conversion < 0.3 else warn if conversion < 0.6 else []).append(f"flujo libre {conversion:.0%} de la utilidad")
    if leverage is not None:
        (bad if leverage > 4 else warn if leverage > 3 else []).append(f"deuda neta {leverage:.1f} veces EBITDA")
    light = "bad" if bad else "warn" if warn else "good"
    return {"piotroski": p, "piotroski_tests": n, "altman_z2": z, "accruals": accruals, "cash_conversion": conversion,
            "net_debt_ebitda": leverage, "light": light, "concerns": bad + warn}
