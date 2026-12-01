#!/usr/bin/env python3
"""Convenience entry point for the Windows Access -> Supabase sync agent.

The Vite website is started separately with `npm run dev` and does not use
Python to serve the frontend. This file simply forwards sync-agent arguments.
"""
from __future__ import annotations

import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
AGENT_DIR = os.path.join(ROOT, "sync_agent")
sys.path.insert(0, AGENT_DIR)

from agent import main as sync_main  # noqa: E402


if __name__ == "__main__":
    raise SystemExit(sync_main())
