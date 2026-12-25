from __future__ import annotations

import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("verify_prism_integration", ROOT / "scripts/verify-prism-integration.py")
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
SPEC.loader.exec_module(MODULE)


class PrismIntegrationContractTests(unittest.TestCase):
    def test_signed_amo_extension_policy_is_present_and_user_manageable(self) -> None:
        self.assertEqual(MODULE.verify(), [])

    def test_extension_uses_official_amo_https_url(self) -> None:
        import json
        policies = json.loads((ROOT / "gecko/distribution/policies.json").read_text(encoding="utf-8"))
        addon = policies["policies"]["ExtensionSettings"]["prism@prismdl.site"]
        self.assertTrue(addon["install_url"].startswith("https://addons.mozilla.org/"))
        self.assertEqual(addon["installation_mode"], "normal_installed")

    def test_signature_verification_is_not_disabled(self) -> None:
        profile = (ROOT / "gecko/branding/pref/kuytu.js").read_text(encoding="utf-8")
        self.assertNotIn("xpinstall.signatures.required", profile)


if __name__ == "__main__":
    unittest.main()
