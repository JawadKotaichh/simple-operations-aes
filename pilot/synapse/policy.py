import json
import logging
import os
from pathlib import Path
import re
from uuid import uuid4

from synapse.api.errors import Codes, SynapseError
from synapse.module_api import NOT_SPAM

MEMBER = "m.room.member"
ENCRYPTION = "m.room.encryption"
HISTORY = "m.room.history_visibility"
ALGORITHM = "m.megolm.v1.aes-sha2"
logger = logging.getLogger(__name__)


class PilotPolicy:
    def __init__(self, config, api):
        self.store = api._hs.get_datastores().main
        self.suffix = ":" + config["server_name"]
        self.max_devices = config["max_devices"]
        self.max_participants = config["max_participants"]
        self.federation = config.get("federation", False)
        self.account_lifecycle = Path(config["account_lifecycle"])
        self.account_lifecycle.mkdir(exist_ok=True, mode=0o700)
        self.media_erasure = Path(config["media_erasure"])
        self.media_erasure.mkdir(exist_ok=True, mode=0o700)
        self.media_repository = api._hs.get_media_repository()
        if not 1 <= self.max_devices <= 50 or not 2 <= self.max_participants <= 100:
            raise ValueError("Invalid pilot device or participant limit")
        api.register_spam_checker_callbacks(check_login_for_spam=self.check_login)
        api.register_third_party_rules_callbacks(
            on_create_room=self.on_create_room,
            check_event_allowed=self.check_event,
            on_user_deactivation_status_changed=self.on_deactivation,
        )
        api.looping_background_call(self.purge_account_media, 2000)

    def enqueue_erasure(self, directory, user_id, mode):
        target = directory / (uuid4().hex + ".json")
        temporary = target.with_suffix(".pending")
        with temporary.open("x", encoding="utf-8") as output:
            json.dump({"user": user_id}, output)
            output.flush()
            os.fsync(output.fileno())
        temporary.chmod(mode)
        temporary.replace(target)

    async def on_deactivation(self, user_id, deactivated, by_admin):
        if not deactivated:
            return
        self.enqueue_erasure(self.account_lifecycle, user_id, 0o640)
        if await self.store.is_user_erased(user_id):
            self.enqueue_erasure(self.media_erasure, user_id, 0o600)

    async def purge_account_media(self):
        for request in list(self.media_erasure.glob("*.json"))[:10]:
            try:
                user_id = json.loads(request.read_text(encoding="utf-8"))["user"]
                items, _ = await self.store.get_local_media_by_user_paginate(0, 100, user_id)
                if items:
                    await self.media_repository.delete_local_media_ids([item.media_id for item in items])
                else:
                    request.unlink()
            except Exception:
                logger.error("Account media erasure is pending after a cleanup error")

    async def check_login(self, user_id, device_id, initial_display_name, request_info, auth_provider_id=None):
        devices = await self.store.get_devices_by_user(user_id)
        if len(devices) >= self.max_devices and device_id not in devices:
            return Codes.FORBIDDEN
        return NOT_SPAM

    async def on_create_room(self, requester, request_content, is_requester_admin):
        invites = request_content.get("invite", [])
        if len(set(invites)) >= self.max_participants or (not self.federation and any(not user.endswith(self.suffix) for user in invites)):
            raise SynapseError(403, "Pilot participant limit or local-account policy", Codes.FORBIDDEN)
        if request_content.get("invite_3pid"):
            raise SynapseError(403, "Use local Matrix account IDs", Codes.FORBIDDEN)
        if request_content.get("visibility") == "public" or request_content.get("preset") == "public_chat":
            raise SynapseError(403, "Pilot rooms must be private", Codes.FORBIDDEN)
        if not self.federation:
            request_content.setdefault("creation_content", {})["m.federate"] = False
        initial = request_content.setdefault("initial_state", [])
        policies = {
            ENCRYPTION: {"algorithm": ALGORITHM},
            HISTORY: {"history_visibility": "joined"},
        }
        initial[:] = [event for event in initial if event.get("type") not in policies]
        initial.extend({"type": kind, "state_key": "", "content": value}
                       for kind, value in policies.items())

    async def check_event(self, event, state):
        if event.type == MEMBER and event.content.get("membership") in {"invite", "join", "knock"}:
            existing = state.get((MEMBER, event.state_key))
            already_counted = existing and existing.content.get("membership") in {"invite", "join"}
            active = sum(
                item.content.get("membership") in {"invite", "join"}
                for (event_type, _), item in state.items() if event_type == MEMBER
            )
            direct = state.get(("m.room.create", ""))
            limit = 2 if direct and direct.content.get("local.hexfield.direct") else self.max_participants
            return bool((self.federation or event.state_key.endswith(self.suffix)) and (already_counted or active < limit)), None
        if event.type == ENCRYPTION:
            return event.content.get("algorithm") == ALGORITHM, None
        if event.type == HISTORY:
            return event.content.get("history_visibility") == "joined", None
        if event.type == "m.room.join_rules":
            return event.content.get("join_rule") == "invite", None
        if event.type == "m.room.message" and (ENCRYPTION, "") in state:
            # Interactive cross-signing uses two-party Matrix verification control events.
            allowed = {"msgtype", "body", "to", "methods", "from_device", "m.mentions"}
            content = event.content
            recipient = content.get("to")
            methods = content.get("methods", [])
            return (
                content.get("msgtype") == "m.key.verification.request"
                and content.get("body") in {
                    None,
                    "A verification request was sent from an incompatible client.",
                    "User is requesting to verify keys with you. However, your client does not support verification, so you will need to use a different verification method.",
                    f"{event.sender} is requesting to verify your key, but your client does not support in-chat key verification. You will need to use legacy key verification to verify keys.",
                }
                and isinstance(recipient, str) and (self.federation or recipient.endswith(self.suffix))
                and (MEMBER, recipient) in state
                and isinstance(methods, (tuple, list)) and 0 < len(methods) <= 4
                and all(method in {"m.sas.v1", "m.qr_code.show.v1", "m.qr_code.scan.v1", "m.reciprocate.v1"} for method in methods)
                and bool(re.fullmatch(r"[A-Za-z0-9_-]{1,128}", content.get("from_device", "")))
                and content.get("m.mentions", {"user_ids": (recipient,)}) in (
                    {"user_ids": (recipient,)}, {"user_ids": [recipient]}
                )
                and set(content).issubset(allowed)
            ), None
        return True, None
