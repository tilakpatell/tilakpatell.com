"""Offline regression checks. Run with Python's unittest discovery."""
import json
import tempfile
import unittest
from pathlib import Path

from mos_espa_layout import LAND_RESEAT, MODULES, PLACES, asset_path, intersects, rectangle, sha256, v4_anchors
from mos_espa_seats import load_stations, match_station


class MosEspaTests(unittest.TestCase):
    def test_footprints_preserve_yaw_and_clearance(self):
        bounds = ((-2, 0, -1), (2, 4, 1))
        footprint = rectangle(10, 20, 90, bounds)
        self.assertEqual(footprint, [[9, 22], [9, 18], [11, 18], [11, 22]])
        adjacent = rectangle(14, 20, 90, bounds)
        self.assertFalse(intersects(footprint, adjacent, clearance=1))
        self.assertTrue(intersects(footprint, adjacent, clearance=2))

    def test_asset_paths_are_anchored_to_the_layer(self):
        with tempfile.TemporaryDirectory() as path:
            root = Path(path)
            layer = root / "out" / "scene.usda"
            self.assertEqual(asset_path(layer, layer.with_name("data.usdc")), "./data.usdc")
            self.assertEqual(asset_path(layer, root / "kit" / "model.usd"), "../kit/model.usd")

    def test_duplicate_station_key_is_rejected(self):
        with tempfile.TemporaryDirectory() as path:
            table = Path(path) / "stations.csv"
            table.write_text("module,sourceIndex\nx,4\nx,4\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Duplicate Land station"):
                load_stations(table)

    def test_v4_anchors_reject_unpinned_catalogue_and_mismatched_station(self):
        with tempfile.TemporaryDirectory() as path:
            root = Path(path)
            places, reseat = root / PLACES, root / LAND_RESEAT
            places.parent.mkdir(parents=True)
            reseat.parent.mkdir(parents=True)
            rows = [{"id": place, "regionX": 5, "regionZ": 30} for place, _ in MODULES.values()]
            places.write_text(json.dumps({"places": rows}), encoding="utf-8")
            land = {
                "catalogVersion": "v4",
                "sourcePins": {"places": {"sha256": sha256(places)}},
                "rows": {row["id"]: {"catalog": {"usdXZ_M": [5, -30]}} for row in rows},
            }
            reseat.write_text(json.dumps(land), encoding="utf-8")
            self.assertEqual(v4_anchors(root)[0]["EspaQuarters"], [5, -30])
            land["rows"][rows[0]["id"]]["catalog"]["usdXZ_M"] = [5, 30]
            reseat.write_text(json.dumps(land), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "anchor mismatch"):
                v4_anchors(root)
            places.write_text("{}", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "pinned v4 catalogue"):
                v4_anchors(root)

    def test_station_selects_the_measured_feet_plane(self):
        module = {"placeId": "quarter", "v4WorldXZ": [5, 30]}
        row = {"sourceIndex": 4, "sourceAsset": "home", "localOriginXZ": [-2, 3]}
        station = {
            "asset": "home", "chartX": "3", "chartZ": "33",
            "feetPlaneY_A": "-5", "feetPlaneY_B": "-6",
            "sampleMinY": "-7", "sampleMaxY": "-4", "sampleCount": "9",
        }
        table = {("quarter", 4): station}
        self.assertEqual(match_station(row, module, table, "A")[1], (3, -5, 33))
        self.assertEqual(match_station(row, module, table, "B")[1], (3, -6, 33))
        station["chartX"] = "3.01"
        with self.assertRaisesRegex(ValueError, "does not match"):
            match_station(row, module, table, "A")
        station["chartX"] = "3"
        station["sampleCount"] = "8"
        with self.assertRaisesRegex(ValueError, "Incomplete Land support"):
            match_station(row, module, table, "A")
