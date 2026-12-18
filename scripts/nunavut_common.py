"""Shared paths, attribution and HTML controls for the Nunavut survey pages."""
from html import escape
import re

from grocery_guides import link
from import_nunavut import CREDIT, TERMS

ROUTE = "nunavut-food-price-survey/"
HISTORY = "2018-and-2025/"
NOTICE = (f'<p class="support">{link(TERMS,CREDIT)} · Nunavut Bureau of Statistics. '
          'Independent, non-commercial presentation by CoolCode. No government endorsement is implied.</p>')


def price(cents):
    return "Unavailable" if cents is None else f"${cents / 100:,.2f}"


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def options(places, picked):
    labels = []
    for kind in ("community", "region", "territory"):
        labels.append(f'<optgroup label="{kind.title()}">')
        for name in sorted(n for n, v in places.items() if v["type"] == kind):
            selected = " selected" if name == picked else ""
            labels.append(f'<option{selected}>{escape(name)}</option>')
        labels.append("</optgroup>")
    return "".join(labels)
