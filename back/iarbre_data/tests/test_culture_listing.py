import pandas as pd
from django.test import SimpleTestCase

from iarbre_data.utils.culture_listing import extract_places, parse_place


def listing(*rows):
    return pd.DataFrame(
        [
            {
                "Nom de la structure": structure,
                "Type de structure": "Autres",
                "E-mail": "someone@example.org",
                "Lieu 1": first,
                "Lieu 2": second,
                "Lieu 3": None,
                "Lieu 4": None,
            }
            for structure, first, second in rows
        ]
    )


class ParsePlaceTest(SimpleTestCase):
    def test_reads_the_address_formats_of_the_listing(self):
        cases = {
            "Hall\n1, place des Archives\n69002 Lyon": "1 place des Archives 69002 Lyon",
            "BML, 30 boulevard Vivier-Merle, Lyon": "30 boulevard Vivier-Merle Lyon",
            "Block - X\n2ème étage : studio\nAdresse : 30ter av Général Leclerc - 69140 Rillieux-la-Pape": "30 ter av Général Leclerc 69140 Rillieux-la-Pape",
            'MJC "le Karbone"25 avenue des frères Lumière, 69008 Lyon': "25 avenue des frères Lumière 69008 Lyon",
            "Espace, 27/29 rue Garon Duret 69008 Lyon": "27 rue Garon Duret 69008 Lyon",
            "29 Rue des Capucins, 69001, Lyon": "29 Rue des Capucins 69001 Lyon",
        }
        for cell, address in cases.items():
            with self.subTest(cell=cell):
                self.assertEqual(parse_place("S", cell)["adresse"], address)

    def test_ignores_a_cell_without_a_complete_address(self):
        self.assertIsNone(parse_place("S", "Site : 24 rue de Chavril (danse)"))
        self.assertIsNone(parse_place("S", "Une salle de 377 place\nUne galerie"))


class ExtractPlacesTest(SimpleTestCase):
    def test_merges_duplicates_and_reports_unlocated_cells(self):
        rows = listing(
            ("A", "Hall, 50, Quai Rambaud\n69002 Lyon", "Un jardin"),
            ("B", "Club au 50 Quai Rambaud, Lyon", None),
        )

        places, skipped = extract_places(rows, [])

        self.assertEqual(places["structure"].tolist(), ["A"])
        self.assertEqual(skipped, ["A - Lieu 2 (no complete address)"])

    def test_never_exports_confidential_places_nor_contacts(self):
        rows = listing(
            (
                "A",
                "Hall, 1 rue X, 69001 Lyon",
                "Adresse confidentielle : 7 rue Y 69330 Jonage",
            )
        )

        places, _ = extract_places(rows, [])

        exported = places.to_csv()
        self.assertNotIn("Jonage", exported)
        self.assertNotIn("@", exported)

    def test_applies_corrections_and_rejects_stale_ones(self):
        rows = listing(("A", "Parc Dupic", None))
        correction = {
            "structure": "A",
            "contains": "Dupic",
            "values": {"lieu": "Parc", "adresse": "Parc Dupic", "emprise": "zone"},
        }

        places, _ = extract_places(rows, [correction])

        self.assertEqual(places["emprise"].tolist(), ["zone"])
        with self.assertRaises(ValueError):
            extract_places(rows, [{**correction, "contains": "Moulin"}])
