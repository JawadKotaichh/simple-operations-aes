import json
import os
from pathlib import Path
from uuid import uuid4

from synapse.api.errors import Codes
from synapse.module_api import NOT_SPAM
from compat import SynapseCompatibility


class PilotPolicy:
    def __init__(self, config, api):
        self.compat = SynapseCompatibility(api)
        self.max_devices = config["max_devices"]
        self.account_lifecycle = Path(config["account_lifecycle"])
        self.account_lifecycle.mkdir(exist_ok=True, mode=0o700)
        if not 1 <= self.max_devices <= 50:
            raise ValueError("Invalid pilot device limit")
        api.register_spam_checker_callbacks(check_login_for_spam=self.check_login)
        api.register_third_party_rules_callbacks(
            on_user_deactivation_status_changed=self.on_deactivation,
        )

    def enqueue_erasure(self, user_id):
        target = self.account_lifecycle / (uuid4().hex + ".json")
        temporary = target.with_suffix(".pending")
        with temporary.open("x", encoding="utf-8") as output:
            json.dump({"user": user_id}, output)
            output.flush()
            os.fsync(output.fileno())
        temporary.chmod(0o640)
        temporary.replace(target)

    async def on_deactivation(self, user_id, deactivated, by_admin):
        if not deactivated:
            return
        self.enqueue_erasure(user_id)

    async def check_login(self, user_id, device_id, initial_display_name, request_info, auth_provider_id=None):
        devices = await self.compat.devices(user_id)
        if len(devices) >= self.max_devices and device_id not in devices:
            return Codes.FORBIDDEN
        return NOT_SPAM
