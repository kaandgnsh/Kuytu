import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class WorkspaceContractTests(unittest.TestCase):
    def setUp(self):
        self.schema = json.loads((ROOT / "gecko/app/workspaces-v1.schema.json").read_text())
        self.example = json.loads((ROOT / "gecko/app/workspaces.example.json").read_text())

    def test_schema_is_versioned_and_closed(self):
        self.assertEqual(self.schema["$schema"], "https://json-schema.org/draft/2020-12/schema")
        self.assertEqual(self.schema["properties"]["schemaVersion"]["const"], 1)
        self.assertFalse(self.schema["additionalProperties"])

    def test_example_has_unique_ids_and_valid_active_workspace(self):
        workspaces = self.example["workspaces"]
        ids = [workspace["id"] for workspace in workspaces]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertIn(self.example["activeWorkspaceId"], ids)
        self.assertGreaterEqual(len(workspaces), 1)

    def test_tab_metadata_does_not_define_auth_or_site_storage(self):
        tab_properties = self.schema["$defs"]["tab"]["properties"]
        forbidden = {"cookies", "password", "token", "localStorage", "sessionStorage", "authorization"}
        self.assertTrue(forbidden.isdisjoint(tab_properties))

    def test_workspace_limits_are_bounded(self):
        self.assertEqual(self.schema["properties"]["workspaces"]["maxItems"], 100)
        self.assertEqual(self.schema["$defs"]["workspace"]["properties"]["tabs"]["maxItems"], 500)


if __name__ == "__main__":
    unittest.main()
