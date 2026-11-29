import os
from ipaddress import IPv4Address
from pathlib import Path
from urllib.parse import urlsplit
import secrets
import re
import subprocess
import sys

import yaml
from compat import require_supported_synapse

require_supported_synapse()
os.umask(0o077)
data = Path(os.environ["PILOT_SYNAPSE_DATA"]).resolve()
data.mkdir(parents=True, exist_ok=True, mode=0o700)
config_path = data / "homeserver.yaml"
log_path = data / "log.yaml"
database = {"name": "sqlite3", "args": {"database": str(data / "homeserver.db")}}
if os.environ.get("PILOT_DB_HOST"):
    database = {
        "name": "psycopg2",
        "args": {
            "user": os.environ.get("PILOT_DB_USER", "synapse"),
            "password": os.environ["PILOT_DB_PASSWORD"],
            "dbname": os.environ.get("PILOT_DB_NAME", "synapse"),
            "host": os.environ["PILOT_DB_HOST"],
            "port": int(os.environ.get("PILOT_DB_PORT", "5432")),
        },
    }
    if os.environ.get("PILOT_DB_SSLMODE"):
        database["args"]["sslmode"] = os.environ["PILOT_DB_SSLMODE"]
    if os.environ.get("PILOT_DB_SSLROOTCERT"):
        database["args"]["sslrootcert"] = os.environ["PILOT_DB_SSLROOTCERT"]

def secret(name):
    path = data / name
    if not path.exists():
        with path.open("x", encoding="utf-8") as output:
            output.write(secrets.token_urlsafe(48))
    return path.read_text(encoding="utf-8").strip()

name = os.environ.get("PILOT_MATRIX_NAME", "hexfield.local")
public_baseurl = os.environ.get("PILOT_PUBLIC_ORIGIN", "http://127.0.0.1:4174").rstrip("/") + "/"
if not re.fullmatch(r"[a-z0-9.-]+(?::[0-9]{1,5})?", name):
    raise ValueError("Configure a valid Matrix server name")
if os.environ.get("HEXFIELD_PRODUCTION") == "1" and (database["name"] != "psycopg2" or
        name == "hexfield.local" or not urlsplit(public_baseurl).hostname or urlsplit(public_baseurl).scheme != "https"):
    raise ValueError("Production needs PostgreSQL, an HTTPS URL and a stable Matrix server name")
identity_path = data / "server-name"
if identity_path.exists():
    if identity_path.read_text(encoding="utf-8").strip() != name:
        raise ValueError("The existing data directory uses a different Matrix server name")
else:
    if config_path.exists() and yaml.safe_load(config_path.read_text(encoding="utf-8"))["server_name"] != name:
        raise ValueError("The existing configuration uses a different Matrix server name")
    with identity_path.open("x", encoding="utf-8") as output:
        output.write(name + "\n")
registration = os.environ.get("PILOT_REGISTRATION", "invite")
if registration not in {"closed", "invite", "public"}:
    raise ValueError("PILOT_REGISTRATION must be closed, invite or public")
federation = os.environ.get("PILOT_FEDERATION") == "1"
retention = os.environ.get("MESSAGE_RETENTION", "30d")
config = {
    "server_name": name,
    "public_baseurl": public_baseurl,
    "listeners": [{"port": 8008, "bind_addresses": ["127.0.0.1"], "tls": False, "type": "http", "x_forwarded": True,
                   "resources": [{"names": ["client"] + (["federation"] if federation else []), "compress": False}]}],
    "database": database,
    "log_config": str(log_path),
    "signing_key_path": str(data / "matrix.signing.key"),
    "registration_shared_secret": secret("registration.secret"),
    "macaroon_secret_key": secret("macaroon.secret"),
    "form_secret": secret("form.secret"),
    "enable_registration": registration != "closed",
    "registration_requires_token": registration == "invite",
    "enable_registration_without_verification": registration == "public",
    "password_config": {"policy": {"enabled": True, "minimum_length": 12}},
    "rc_registration": {"per_second": 0.1, "burst_count": 12},
    "allow_guest_access": False,
    "trusted_key_servers": [],
    "allow_public_rooms_without_auth": False,
    "allow_public_rooms_over_federation": False,
    "allow_profile_lookup_over_federation": False,
    "enable_3pid_lookup": False,
    "enable_authenticated_media": True,
    "url_preview_enabled": False,
    "report_stats": False,
    "rc_login": {
        "address": {"per_second": 0.5, "burst_count": 20},
        "account": {"per_second": 0.3, "burst_count": 5},
        "failed_attempts": {"per_second": 0.1, "burst_count": 3},
    },
    "rc_message": {"per_second": 2, "burst_count": 30},
    "max_upload_size": "25M",
    "media_store_path": str(data / "media"),
    "media_retention": {"local_media_lifetime": retention},
    "retention": {
        "enabled": True,
        "default_policy": {"max_lifetime": retention},
        "allowed_lifetime_max": retention,
        "purge_jobs": [{"interval": os.environ.get("MESSAGE_PURGE_INTERVAL", "15m")}],
    },
    "modules": [{
        "module": "policy.PilotPolicy",
        "config": {
            "server_name": name,
            "max_devices": int(os.environ.get("MAX_TRUSTED_DEVICES", "5")),
            "max_participants": int(os.environ.get("MAX_GROUP_PARTICIPANTS", "25")),
            "federation": federation,
            "account_lifecycle": os.environ["PILOT_ACCOUNT_LIFECYCLE"],
            "media_erasure": str(data / "media-erasure"),
        },
    }],
}
if not federation:
    config["federation_domain_whitelist"] = []
if os.environ.get("PILOT_PUSH_SUBJECT"):
    address = IPv4Address("127.0.0.1")
    config["ip_range_whitelist"] = [f"{address}/32"]
issuer = os.environ.get("PILOT_OIDC_ISSUER")
if issuer:
    parsed = urlsplit(issuer)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("Configure an HTTPS OpenID Connect issuer")
    config["sso"] = {"client_whitelist": [public_baseurl]}
    assurance_claim = os.environ.get("PILOT_OIDC_ASSURANCE_CLAIM", "acr")
    assurance_value = os.environ["PILOT_OIDC_ASSURANCE_VALUE"]
    provider = {
        "idp_id": "hexfield",
        "idp_name": "Passkey provider",
        "issuer": issuer,
        "client_id": os.environ["PILOT_OIDC_CLIENT_ID"],
        "client_secret": os.environ["PILOT_OIDC_CLIENT_SECRET"],
        "pkce_method": "always",
        "scopes": ["openid", "email", "profile"],
        "allow_existing_users": False,
        "enable_registration": registration == "public",
        "user_mapping_provider": {"config": {"localpart_template": "idp_{{ user.sub }}"}},
        "attribute_requirements": [
            {"attribute": assurance_claim, "value": assurance_value},
        ],
    }
    if assurance_claim == "acr":
        provider["additional_authorization_parameters"] = {"acr_values": assurance_value}
    config["oidc_providers"] = [provider]
def write_generated(path, configuration):
    temporary = path.with_suffix(".new")
    with temporary.open("w", encoding="utf-8") as output:
        yaml.safe_dump(configuration, output)
    temporary.replace(path)

write_generated(config_path, config)
write_generated(log_path, {
    "version": 1,
    "formatters": {"brief": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "brief"}},
    "loggers": {"synapse.access.http.8008": {"level": "ERROR"}},
    "root": {"level": "WARNING", "handlers": ["console"]},
})
if "--prepare" in sys.argv:
    sys.exit(0)
command = [sys.executable, "-m", "synapse.app.homeserver", "-c", str(config_path)]
subprocess.run([*command, "--generate-keys"], check=True)
if os.name == "nt":
    sys.exit(subprocess.call(command))
os.execv(sys.executable, command)
