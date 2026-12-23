import re

import pandas as pd

PLACE_COLUMNS = ["Lieu 1", "Lieu 2", "Lieu 3", "Lieu 4"]
CSV_COLUMNS = ["structure", "lieu", "type", "adresse", "emprise"]

ADDRESS = re.compile(
    r"(?P<number>\d+)(?:[/-]\d+)?\s*(?P<suffix>(?i:bis|ter)\b)?,?\s*"
    r"(?P<street>(?i:rue|quai|avenue|av\.?|boulevard|cours|place|chemin|square)\s[^\n,;()]*?)"
    r"(?:[\s,–-]+(?P<postcode>69\d{3})[\s,]+|,\s*)"
    r"(?P<city>[A-ZÀ-Ý][\w'’-]*(?: [A-ZÀ-Ý][\w'’-]*)*)"
)
LABEL_END = re.compile(r"[\n,;:(_]|\s[-–]\s")


def parse_place(structure: str, cell: str) -> dict | None:
    """Label and address of a free-text place cell, None without a complete address."""
    match = ADDRESS.search(cell)
    if match is None:
        return None
    label = LABEL_END.split(cell[: match.start()])[0].strip(' "')
    parts = match.group("number", "suffix", "street", "postcode", "city")
    return {
        "lieu": label or structure,
        "adresse": " ".join(part.strip() for part in parts if part),
        "emprise": "batiment",
    }


def extract_places(
    listing: pd.DataFrame, corrections: list[dict]
) -> tuple[pd.DataFrame, list[str]]:
    """Public places of the listing, and the cells skipped because they cannot be located.

    A correction overrides CSV columns of the cells of its structure containing its text.
    Raises ValueError when a correction matches no cell: the listing changed since.
    """
    places, skipped, used = {}, [], set()
    for _, row in listing.iterrows():
        structure = row["Nom de la structure"]
        for column in PLACE_COLUMNS:
            cell = row[column]
            if pd.isna(cell):
                continue
            place = parse_place(structure, cell)
            if "confidentiel" in cell.lower():
                skipped.append(f"{structure} - {column} (confidential)")
                continue
            for index, correction in enumerate(corrections):
                if (
                    correction["structure"] == structure
                    and correction["contains"] in cell
                ):
                    used.add(index)
                    place = {**(place or {}), **correction["values"]}
            if place is None:
                skipped.append(f"{structure} - {column} (no complete address)")
                continue
            place = {
                "structure": structure,
                "type": row["Type de structure"],
                **place,
            }
            street_and_city = re.sub(r"\b69\d{3}\b|\W", "", place["adresse"]).lower()
            places.setdefault((street_and_city, place["emprise"]), place)
    unused = [
        f"{correction['structure']} / {correction['contains']}"
        for index, correction in enumerate(corrections)
        if index not in used
    ]
    if unused:
        raise ValueError(f"Corrections matching no listing cell: {unused}")
    return pd.DataFrame(places.values(), columns=CSV_COLUMNS), list(
        dict.fromkeys(skipped)
    )
