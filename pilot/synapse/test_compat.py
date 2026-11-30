import unittest
from unittest.mock import patch

from compat import SUPPORTED_SYNAPSE, SynapseCompatibility, require_supported_synapse


class CompatibilityTest(unittest.TestCase):
    def test_installed_version_is_supported(self):
        require_supported_synapse()

    def test_unsupported_version_is_rejected_before_private_api_access(self):
        with patch("compat.version", return_value="0.0.0"):
            with self.assertRaisesRegex(RuntimeError, SUPPORTED_SYNAPSE):
                SynapseCompatibility(object())
