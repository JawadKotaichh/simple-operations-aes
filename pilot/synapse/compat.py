from importlib.metadata import version


SUPPORTED_SYNAPSE = "1.166.0"


def require_supported_synapse():
    if version("matrix-synapse") != SUPPORTED_SYNAPSE:
        raise RuntimeError(f"HEXFIELD requires Matrix Synapse {SUPPORTED_SYNAPSE}")


class SynapseCompatibility:
    """Private operations without equivalents on the pinned ModuleApi."""

    def __init__(self, api):
        require_supported_synapse()
        self.devices = api._hs.get_datastores().main.get_devices_by_user
