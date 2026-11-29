"""
Thin wrapper around Supabase's auto-generated REST API (PostgREST), talking
straight to the `synced_records` table created by ../supabase/schema.sql.

There is no custom cloud server in this project anymore - Supabase's REST
API IS the cloud service. This module replaces the old cloud_client.py,
which talked to a hand-written FastAPI app instead; the function signatures
below (`is_reachable`, `push`, `pull`) are kept identical so sync_engine.py
barely needed to change.

Auth: this agent runs on a trusted PC, so it uses the SUPABASE_SERVICE_ROLE_KEY,
which bypasses Row Level Security entirely - no header-based shared secret
needed, Supabase's own key system replaces that.
"""
import logging
from typing import Any, Dict, List

import requests

from config import config

logger = logging.getLogger("sync_agent.cloud")

_TABLE = "synced_records"


def _rest_url(path: str = "") -> str:
    return f"{config.supabase_url}/rest/v1/{_TABLE}{path}"


def _headers(prefer: str = "") -> Dict[str, str]:
    headers = {
        "apikey": config.supabase_service_role_key,
        "Authorization": f"Bearer {config.supabase_service_role_key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    return headers


def is_reachable() -> bool:
    try:
        resp = requests.get(
            _rest_url(),
            headers=_headers(),
            params={"select": "record_key", "limit": 1},
            timeout=config.connectivity_timeout_seconds,
        )
        return resp.status_code == 200
    except requests.RequestException:
        return False


def push(table_name: str, records: List[Dict[str, Any]], deleted_keys: List[str]) -> Dict[str, Any]:
    """
    Upserts changed rows and marks deleted ones, in one request. Uses
    PostgREST's upsert (Prefer: resolution=merge-duplicates) against the
    (table_name, record_key) primary key - equivalent to the old service's
    `INSERT ... ON CONFLICT DO UPDATE`. `updated_at` is intentionally left
    out of the payload - a database trigger (see schema.sql) always sets it
    server-side.
    """
    # PostgREST/Supabase rejects a single upsert statement when the same
    # conflict key occurs twice in the payload (HTTP 500 / SQLSTATE 21000).
    # This can happen with legacy Access data or stale metadata. Keep the
    # last occurrence of each key and log the collision instead of losing the
    # whole sync cycle.
    by_key: Dict[str, Dict[str, Any]] = {}
    duplicate_keys = []
    for rec in records:
        key = rec["record_key"]
        if key in by_key:
            duplicate_keys.append(key)
        by_key[key] = {
            "table_name": table_name,
            "record_key": key,
            "data": rec["data"],
            "row_hash": rec["row_hash"],
            "device_id": config.device_id,
            "deleted": False,
        }
    for key in deleted_keys:
        if key in by_key:
            duplicate_keys.append(key)
        by_key[key] = {
            "table_name": table_name,
            "record_key": key,
            "data": {},
            "row_hash": "deleted",
            "device_id": config.device_id,
            "deleted": True,
        }
    if duplicate_keys:
        logger.warning("Duplicate record_key(s) in '%s' payload: %d collision(s), examples=%s", table_name, len(duplicate_keys), duplicate_keys[:10])
    rows = list(by_key.values())

    if not rows:
        return {"table_name": table_name, "upserted": 0, "deleted": 0}

    resp = requests.post(
        _rest_url(),
        headers=_headers(prefer="resolution=merge-duplicates,return=representation"),
        params={"on_conflict": "table_name,record_key"},
        json=rows,
        timeout=config.request_timeout_seconds,
    )
    if not resp.ok:
        body = resp.text[:4000]
        raise RuntimeError(
            f"Supabase push failed: HTTP {resp.status_code} {resp.reason}; response={body}"
        )

    try:
        returned = resp.json()
    except ValueError as exc:
        raise RuntimeError(
            f"Supabase push returned HTTP {resp.status_code} but not JSON: {resp.text[:2000]}"
        ) from exc

    if not isinstance(returned, list) or len(returned) != len(rows):
        raise RuntimeError(
            f"Supabase push verification failed for '{table_name}': sent {len(rows)} row(s), "
            f"server returned {len(returned) if isinstance(returned, list) else 'non-list'} row(s)"
        )

    expected = {(table_name, r["record_key"]) for r in rows}
    actual = {(r.get("table_name"), r.get("record_key")) for r in returned}
    missing = expected - actual
    if missing:
        raise RuntimeError(
            f"Supabase push verification failed for '{table_name}': missing keys {sorted(missing)[:10]}"
        )

    return {"table_name": table_name, "upserted": len(records), "deleted": len(deleted_keys)}


def pull(table_name: str, since: str) -> List[Dict[str, Any]]:
    """
    Rows changed since `since` (ISO 8601), excluding this same device's own
    pushes - same semantics as the old /sync/pull endpoint, expressed as a
    PostgREST filter query instead.
    """
    resp = requests.get(
        _rest_url(),
        headers=_headers(),
        params={
            "table_name": f"eq.{table_name}",
            "updated_at": f"gt.{since}",
            "device_id": f"neq.{config.device_id}",
            "order": "updated_at.asc",
            "limit": config.max_pull_records,
            "select": "record_key,data,row_hash,device_id,updated_at,deleted",
        },
        timeout=config.request_timeout_seconds,
    )
    resp.raise_for_status()
    return resp.json()


AGENT_VERSION = "1.1-heartbeat"
_HEARTBEAT_TABLE = "__agent_heartbeat__"


def send_heartbeat(access_reachable: bool, supabase_reachable: bool = True, last_error: str = "") -> None:
    """
    Writes one small row per PC (table_name='__agent_heartbeat__', record_key=<device_id>) so the
    web admin can show "agent online / Access reachable / last error". Never raises: a failed
    heartbeat must not affect syncing. These rows are not in schema_metadata.json, so the agent
    never pulls or applies them to Access.
    """
    row = {
        "table_name": _HEARTBEAT_TABLE,
        "record_key": config.device_id,
        "data": {
            "accessReachable": bool(access_reachable),
            "supabaseReachable": bool(supabase_reachable),
            "lastError": (last_error or "")[:300],
            "pollIntervalSeconds": config.poll_interval_seconds,
            "version": AGENT_VERSION,
        },
        "row_hash": "heartbeat",
        "device_id": config.device_id,
        "deleted": False,
    }
    try:
        requests.post(
            _rest_url(),
            headers=_headers(prefer="resolution=merge-duplicates,return=minimal"),
            params={"on_conflict": "table_name,record_key"},
            json=[row],
            timeout=config.request_timeout_seconds,
        ).raise_for_status()
    except Exception as exc:  # noqa: BLE001
        logger.debug("Heartbeat not sent: %s", exc)
