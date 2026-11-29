from importlib.metadata import version


SUPPORTED_SYNAPSE = "1.166.0"


def require_supported_synapse():
    if version("matrix-synapse") != SUPPORTED_SYNAPSE:
        raise RuntimeError(f"HEXFIELD requires Matrix Synapse {SUPPORTED_SYNAPSE}")


class SynapseCompatibility:
    """Private operations without equivalents on the pinned ModuleApi."""

    def __init__(self, api):
        require_supported_synapse()
        store = api._hs.get_datastores().main
        repository = api._hs.get_media_repository()
        self.devices = store.get_devices_by_user
        self.is_erased = store.is_user_erased
        self.local_media = store.get_local_media_by_user_paginate
        self.delete_local_media = repository.delete_local_media_ids
