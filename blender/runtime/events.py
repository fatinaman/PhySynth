"""Structured stdout events for the PhySynth Blender runtime."""

from __future__ import annotations

import json
from typing import Any

PREFIX = "PHYSYNTH_EVENT "
PROTOCOL_VERSION = "1.0"


def emit(job_id: str, event_type: str, **payload: Any) -> None:
    event = {
        "protocol_version": PROTOCOL_VERSION,
        "job_id": job_id,
        "type": event_type,
        **payload,
    }
    print(f"{PREFIX}{json.dumps(event, separators=(',', ':'))}", flush=True)
