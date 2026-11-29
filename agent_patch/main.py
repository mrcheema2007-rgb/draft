"""
PC sync agent entrypoint.

This connects to the Access database directly via pyodbc (access_db.py) -
no pharmacy_access_api server needs to be running. This is meant to be the
one program that auto-starts on this PC (see README.md's Task Scheduler
setup).

Run continuously (recommended):
    python main.py

Or run exactly one sync cycle and exit (useful for testing, or for
triggering from an external scheduler instead of this script's own loop):
    python main.py --once
"""
import argparse
import logging
import logging.handlers
import sys
import time

import access_db
import state_db
import sync_engine
import schema_metadata as meta
import supabase_client
from config import config


def configure_logging() -> None:
    formatter = logging.Formatter("%(asctime)s | %(levelname)s | %(name)s | %(message)s")

    root = logging.getLogger("sync_agent")
    root.setLevel(logging.INFO)
    root.propagate = False
    if root.handlers:
        return

    console = logging.StreamHandler()
    console.setFormatter(formatter)
    root.addHandler(console)

    file_handler = logging.handlers.RotatingFileHandler(
        config.log_file, maxBytes=5_000_000, backupCount=5, encoding="utf-8"
    )
    file_handler.setFormatter(formatter)
    root.addHandler(file_handler)


logger = logging.getLogger("sync_agent.main")


def run_cycle_with_backoff(max_retries: int = 3) -> None:
    if not access_db.is_reachable():
        logger.info("Access database not reachable right now (file locked, path wrong, or driver missing) - skipping this cycle.")
        supabase_client.send_heartbeat(False, last_error="Access database not reachable (file locked, wrong path or ODBC driver missing)")
        return

    if not supabase_client.is_reachable():
        logger.info("Supabase not reachable (no internet, wrong SUPABASE_URL, or project paused). Skipping this cycle.")
        return

    delay = 2
    last_error = ""
    for attempt in range(1, max_retries + 1):
        try:
            sync_engine.run_one_cycle()
            logger.info("Sync cycle completed successfully.")
            supabase_client.send_heartbeat(True)
            return
        except Exception as exc:  # noqa: BLE001
            last_error = str(exc)
            logger.error("Sync cycle failed (attempt %d/%d): %s", attempt, max_retries, exc)
            if attempt < max_retries:
                time.sleep(delay)
                delay *= 2
    logger.error("Sync cycle failed after %d attempts - will try again next cycle.", max_retries)
    supabase_client.send_heartbeat(True, last_error=last_error)


def diagnose() -> int:
    """Run connectivity/schema checks and print actionable diagnostics."""
    logger.info("=== Sync agent diagnostic ===")
    logger.info("Python executable: %s", sys.executable)
    logger.info("Access DB: %s", config.access_db_path)
    logger.info("Access reachable: %s", access_db.is_reachable())
    logger.info("Supabase URL: %s", config.supabase_url)
    logger.info("Supabase reachable/authenticated: %s", supabase_client.is_reachable())
    failures = 0
    if not access_db.is_reachable():
        failures += 1
    if not supabase_client.is_reachable():
        failures += 1
    for table in meta.TABLE_NAMES:
        allow = config.table_allowlist()
        if allow and table not in allow:
            continue
        try:
            rows = access_db.export_table(table)
            logger.info("TABLE %-30s Access rows=%d", table, len(rows))
        except Exception as exc:
            failures += 1
            logger.error("TABLE %-30s FAILED: %s", table, exc)
    logger.info("=== Diagnostic complete: %s ===", "OK" if failures == 0 else f"{failures} failure(s)")
    return 0 if failures == 0 else 1


def main() -> None:
    parser = argparse.ArgumentParser(description="Pharmacy PC sync agent")
    parser.add_argument("--once", action="store_true", help="Run a single sync cycle and exit")
    parser.add_argument("--diagnose", action="store_true", help="Check Access, Supabase, and every configured table")
    args = parser.parse_args()

    configure_logging()
    state_db.init_db()

    logger.info("Sync agent starting - device_id=%s", config.device_id)
    logger.info("Access DB:     %s", config.access_db_path)
    logger.info("Supabase URL:  %s", config.supabase_url)

    if args.diagnose:
        return_code = diagnose()
        sys.exit(return_code)

    if args.once:
        run_cycle_with_backoff()
        return

    logger.info("Running continuously, polling every %d seconds. Press Ctrl+C to stop.", config.poll_interval_seconds)
    try:
        while True:
            run_cycle_with_backoff()
            time.sleep(config.poll_interval_seconds)
    except KeyboardInterrupt:
        logger.info("Stopped by user.")
        sys.exit(0)


if __name__ == "__main__":
    main()
