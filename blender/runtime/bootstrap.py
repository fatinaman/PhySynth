"""PhySynth Blender-side entry point. This file runs only inside Blender."""

from __future__ import annotations

import argparse
import json
import runpy
import sys
import traceback
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from events import emit
from generators.collision.generator import generate_pair


def parse_arguments() -> argparse.Namespace:
    runtime_arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(prog="physynth-bootstrap")
    parser.add_argument("--job", required=True)
    return parser.parse_args(runtime_arguments)


def load_job(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as handle:
        value = json.load(handle)
    if not isinstance(value, dict) or value.get("protocol_version") != "1.0":
        raise ValueError("Unsupported or malformed PhySynth job envelope")
    return value


def main() -> None:
    arguments = parse_arguments()
    job = load_job(Path(arguments.job))
    job_id = str(job["job_id"])
    emit(
        job_id,
        "RUNTIME_READY",
        blender_version=".".join(str(part) for part in bpy.app.version),
    )
    operation = job.get("operation")
    if operation not in {"VERIFY_RUNTIME", "VALIDATE_SCRIPT", "GENERATE_PAIR"}:
        raise ValueError(f"Unsupported PhySynth operation: {operation}")
    if operation == "GENERATE_PAIR":
        generate_pair(job, emit)
        emit(job_id, "VALIDATION_COMPLETE")
        return
    run_name = (
        "__physynth_runtime_test__"
        if operation == "VERIFY_RUNTIME"
        else "__physynth_script_validation__"
    )
    runpy.run_path(str(job["script_path"]), run_name=run_name)
    emit(job_id, "VALIDATION_COMPLETE")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        fallback_job_id = "unknown"
        try:
            fallback_job_id = str(load_job(Path(parse_arguments().job)).get("job_id", "unknown"))
        except Exception:
            pass
        emit(
            fallback_job_id,
            "ERROR",
            message=str(error),
            details=traceback.format_exc(),
        )
        raise
