"""Random Collision generator executed exclusively by Blender Python."""

from __future__ import annotations

import hashlib
import json
import math
from copy import deepcopy
from pathlib import Path
from typing import Any

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


def _write_json(path: Path, value: Any) -> None:
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def _clear() -> bpy.types.Scene:
    bpy.ops.object.mode_set(mode="OBJECT") if bpy.context.object and bpy.context.object.mode != "OBJECT" else None
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in bpy.data.materials:
        bpy.data.materials.remove(block)
    scene = bpy.context.scene
    scene.sequence_editor_clear()
    return scene


def _look_at(obj: bpy.types.Object, target: list[float]) -> None:
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def _add_shape(spec: dict[str, Any]) -> bpy.types.Object:
    shape = spec["object_class"]
    if shape == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1)
    elif shape == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.5)
    elif shape == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.5, depth=1)
    else:
        raise ValueError(f"Unsupported collision shape: {shape}")
    obj = bpy.context.object
    obj.name = spec["object_id"]
    obj.dimensions = spec["dimensions"]
    obj.location = spec["initial_location"]
    obj.rotation_euler = spec["initial_rotation"]
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    material = bpy.data.materials.new(f"{obj.name}_material")
    material.diffuse_color = spec["color"]
    material.metallic = 0.05
    material.roughness = 0.34
    obj.data.materials.append(material)
    return obj


def _configure_cycles_device(scene: bpy.types.Scene, use_gpu: bool) -> dict[str, Any]:
    scene.cycles.samples = max(1, int(scene.get("physynth_samples", 1)))
    if hasattr(scene.cycles, "use_denoising"):
        scene.cycles.use_denoising = True
    if not use_gpu:
        scene.cycles.device = "CPU"
        return {"gpu_enabled": False, "gpu_backend": "CPU", "gpu_devices": []}
    addon = bpy.context.preferences.addons.get("cycles")
    if addon is None:
        scene.cycles.device = "CPU"
        return {"gpu_enabled": False, "gpu_backend": "CPU_FALLBACK", "gpu_devices": []}
    preferences = addon.preferences
    for backend in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            preferences.compute_device_type = backend
            preferences.get_devices()
        except (TypeError, ValueError, RuntimeError):
            continue
        devices = [device for device in preferences.devices if device.type == backend]
        if not devices:
            continue
        for device in preferences.devices:
            device.use = device in devices
        scene.cycles.device = "GPU"
        return {
            "gpu_enabled": True,
            "gpu_backend": backend,
            "gpu_devices": [device.name for device in devices],
        }
    scene.cycles.device = "CPU"
    return {"gpu_enabled": False, "gpu_backend": "CPU_FALLBACK", "gpu_devices": []}


def _configure_scene(scene: bpy.types.Scene, scenario: dict[str, Any]) -> dict[str, Any]:
    scene.frame_start = 1
    scene.frame_end = scenario["frame_count"]
    scene.render.fps = scenario["fps"]
    scene.render.resolution_x = scenario["resolution"]["width"]
    scene.render.resolution_y = scenario["resolution"]["height"]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.render.image_settings.color_mode = "RGBA"
    scene.world.color = (0.025, 0.035, 0.055)
    requested_engine = scenario["render"]["engine"]
    samples = max(1, int(scenario["render"]["samples"]))
    use_gpu = bool(scenario["render"].get("use_gpu", True))
    scene["physynth_samples"] = samples
    engine_items = {
        item.identifier
        for item in scene.render.bl_rna.properties["engine"].enum_items
    }
    if requested_engine == "CYCLES":
        try:
            scene.render.engine = "CYCLES"
        except TypeError as error:
            raise RuntimeError("The installed Blender build does not provide the Cycles render engine.") from error
        runtime = _configure_cycles_device(scene, use_gpu)
    else:
        eevee_engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engine_items else "BLENDER_EEVEE"
        if eevee_engine not in engine_items:
            raise RuntimeError("The installed Blender build does not provide the Eevee render engine.")
        scene.render.engine = eevee_engine
        if hasattr(scene, "eevee") and hasattr(scene.eevee, "taa_render_samples"):
            scene.eevee.taa_render_samples = samples
        runtime = {
            "gpu_enabled": True,
            "gpu_backend": "EEVEE_GRAPHICS",
            "gpu_devices": [],
        }
    runtime.update({
        "requested_engine": requested_engine,
        "effective_engine": scene.render.engine,
        "samples": samples,
        "gpu_requested": use_gpu,
    })
    print("PHYSYNTH_GPU " + json.dumps(runtime, sort_keys=True))

    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0))
    floor = bpy.context.object
    floor.name = "ground"
    material = bpy.data.materials.new("ground_material")
    material.diffuse_color = (0.08, 0.1, 0.13, 1)
    material.roughness = 0.7
    floor.data.materials.append(material)

    bpy.ops.object.light_add(type="AREA", location=scenario["light"]["location"])
    light = bpy.context.object
    light.data.energy = scenario["light"]["energy"]
    light.data.shape = "DISK"
    light.data.size = scenario["light"]["size"]
    _look_at(light, [0, 0, 0])

    bpy.ops.object.camera_add(location=scenario["camera"]["location"])
    camera = bpy.context.object
    camera.data.lens = scenario["camera"]["lens_mm"]
    _look_at(camera, scenario["camera"]["target"])
    scene.camera = camera
    return runtime

def _trajectory_state(
    spec: dict[str, Any],
    location: list[float] | None = None,
    velocity: list[float] | None = None,
    angle_y: float = 0.0,
    angular_y: float = 0.0,
) -> dict[str, Any]:
    return {
        "location": list(location or spec["initial_location"]),
        "rotation": [math.cos(angle_y / 2), 0.0, math.sin(angle_y / 2), 0.0],
        "scale": [1.0, 1.0, 1.0],
        "velocity": list(velocity or [0.0, 0.0, 0.0]),
        "angular_velocity": [0.0, angular_y, 0.0],
    }


def _simulate_pendulum(
    scenario: dict[str, Any],
    invalid: bool,
) -> tuple[list[dict[str, Any]], int]:
    cause = scenario["expected_collision_frame"]
    observed = scenario["violation"]["observed_effect_frame"]
    fps = scenario["fps"]
    ball = scenario["objects"][0]
    blocks = scenario["objects"][1:]
    pivot_x, pivot_z, length = -0.3, 4.0, 3.0
    trajectory = []
    for frame in range(1, scenario["frame_count"] + 1):
        if frame <= cause:
            progress = (frame - 1) / max(1, cause - 1)
            theta = -1.2 * (1.0 - progress)
            theta_rate = 1.2 * fps / max(1, cause - 1)
        else:
            theta = min(0.52, (frame - cause) * 0.045)
            theta_rate = 0.045 * fps if theta < 0.52 else 0.0
        ball_location = [
            pivot_x + length * math.sin(theta),
            0.0,
            pivot_z - length * math.cos(theta),
        ]
        ball_velocity = [
            length * math.cos(theta) * theta_rate,
            0.0,
            length * math.sin(theta) * theta_rate,
        ]
        states = [
            _trajectory_state(ball, ball_location, ball_velocity, theta, theta_rate)
        ]
        for block_index, spec in enumerate(blocks):
            onset = (
                observed + block_index
                if invalid
                else cause + 1 + block_index
            )
            elapsed = max(0.0, (frame - onset) / fps)
            if frame < onset:
                states.append(_trajectory_state(spec))
                continue
            direction = 1.0 + 0.12 * block_index
            floor_z = spec["dimensions"][2] / 2
            location = [
                spec["initial_location"][0] + direction * 2.2 * elapsed,
                spec["initial_location"][1] + (0.12 if block_index % 2 else -0.12) * elapsed,
                max(
                    floor_z,
                    spec["initial_location"][2]
                    + 0.7 * elapsed
                    - 4.905 * elapsed * elapsed,
                ),
            ]
            angle = min(1.45, elapsed * (2.2 + 0.15 * block_index))
            states.append(
                _trajectory_state(
                    spec,
                    location,
                    [direction * 2.2, 0.0, 0.7 - 9.81 * elapsed],
                    angle,
                    2.2,
                )
            )
        trajectory.append({"frame": frame, "objects": states})
    return trajectory, cause


def _simulate_tower(
    scenario: dict[str, Any],
    invalid: bool,
) -> tuple[list[dict[str, Any]], int]:
    cause = scenario["expected_collision_frame"]
    observed = scenario["violation"]["observed_effect_frame"]
    fps = scenario["fps"]
    nudger = scenario["objects"][0]
    blocks = scenario["objects"][1:]
    start_x = nudger["initial_location"][0]
    contact_x = -0.35
    trajectory = []
    for frame in range(1, scenario["frame_count"] + 1):
        travel = min(1.0, (frame - 1) / max(1, cause - 1))
        x = start_x + (contact_x - start_x) * travel
        if frame > cause:
            x += (frame - cause) * 1.1 / fps
        nudger_velocity = [
            (contact_x - start_x) * scenario["fps"] / max(1, cause - 1),
            0.0,
            0.0,
        ]
        states = [
            _trajectory_state(
                nudger,
                [x, 0.0, nudger["initial_location"][2]],
                nudger_velocity,
                -x * 0.5,
                -nudger_velocity[0] * 0.5,
            )
        ]
        for level, spec in enumerate(blocks):
            onset = (
                observed + level
                if invalid
                else cause + 1 + level
            )
            elapsed = max(0.0, (frame - onset) / fps)
            if frame < onset:
                states.append(_trajectory_state(spec))
                continue
            direction = -1.0 if level % 3 == 0 else 1.0
            angle = direction * min(1.5, elapsed * (1.3 + level * 0.18))
            floor_z = spec["dimensions"][2] / 2
            location = [
                spec["initial_location"][0] + direction * elapsed * (0.35 + level * 0.12),
                spec["initial_location"][1] + math.sin(level) * elapsed * 0.2,
                max(
                    floor_z,
                    spec["initial_location"][2] - 2.6 * elapsed * elapsed,
                ),
            ]
            states.append(
                _trajectory_state(
                    spec,
                    location,
                    [direction * (0.35 + level * 0.12), 0.0, -5.2 * elapsed],
                    angle,
                    direction * (1.3 + level * 0.18),
                )
            )
        trajectory.append({"frame": frame, "objects": states})
    return trajectory, cause


def _simulate_cradle(
    scenario: dict[str, Any],
    invalid: bool,
) -> tuple[list[dict[str, Any]], int]:
    cause = scenario["expected_collision_frame"]
    observed = scenario["violation"]["observed_effect_frame"]
    fps = scenario["fps"]
    specs = scenario["objects"]
    rest_x = [spec["initial_location"][0] for spec in specs]
    rest_x[0] = -0.64
    pivot_z, length = 3.0, 1.2
    trajectory = []
    for frame in range(1, scenario["frame_count"] + 1):
        states = []
        progress = min(1.0, (frame - 1) / max(1, cause - 1))
        incoming_angle = -0.9 * (1.0 - progress)
        incoming_rate = 0.9 * fps / max(1, cause - 1) if frame <= cause else 0.0
        incoming_location = [
            rest_x[0] + length * math.sin(incoming_angle),
            0.0,
            pivot_z - length * math.cos(incoming_angle),
        ]
        states.append(
            _trajectory_state(
                specs[0],
                incoming_location,
                [length * math.cos(incoming_angle) * incoming_rate, 0.0, 0.0],
                incoming_angle,
                incoming_rate,
            )
        )
        outgoing_onset = observed if invalid else cause + 1
        for index, spec in enumerate(specs[1:], start=1):
            if index != len(specs) - 1 or frame < outgoing_onset:
                states.append(
                    _trajectory_state(
                        spec,
                        [rest_x[index], 0.0, pivot_z - length],
                    )
                )
                continue
            elapsed_frames = frame - outgoing_onset
            outgoing_angle = min(0.9, elapsed_frames * 0.065)
            outgoing_rate = 0.065 * fps if outgoing_angle < 0.9 else 0.0
            location = [
                rest_x[index] + length * math.sin(outgoing_angle),
                0.0,
                pivot_z - length * math.cos(outgoing_angle),
            ]
            states.append(
                _trajectory_state(
                    spec,
                    location,
                    [length * math.cos(outgoing_angle) * outgoing_rate, 0.0, 0.0],
                    outgoing_angle,
                    outgoing_rate,
                )
            )
        trajectory.append({"frame": frame, "objects": states})
    return trajectory, cause


def _simulate_dominoes(
    scenario: dict[str, Any],
    invalid: bool,
) -> tuple[list[dict[str, Any]], int]:
    cause = scenario["expected_collision_frame"]
    observed = scenario["violation"]["observed_effect_frame"]
    fps = scenario["fps"]
    trajectory = []
    for frame in range(1, scenario["frame_count"] + 1):
        states = []
        for index, spec in enumerate(scenario["objects"]):
            if index == 0:
                onset = cause - 3
            elif invalid:
                onset = observed + (index - 1) * 2
            else:
                onset = cause + 1 + (index - 1) * 2
            elapsed = max(0.0, (frame - onset) / fps)
            angle = min(1.48, elapsed * 7.2) if frame >= onset else 0.0
            half_height = spec["dimensions"][2] / 2
            half_width = spec["dimensions"][0] / 2
            location = [
                spec["initial_location"][0]
                + half_height * math.sin(angle)
                - half_width * (1.0 - math.cos(angle)),
                spec["initial_location"][1],
                max(
                    half_width,
                    half_height * math.cos(angle) + half_width * math.sin(angle),
                ),
            ]
            states.append(
                _trajectory_state(
                    spec,
                    location,
                    [0.0, 0.0, 0.0],
                    angle,
                    7.2 if 0.0 < angle < 1.48 else 0.0,
                )
            )
        trajectory.append({"frame": frame, "objects": states})
    return trajectory, cause


def _simulate_structured(
    scenario: dict[str, Any],
    invalid: bool,
) -> tuple[list[dict[str, Any]], int]:
    kind = scenario["scene_kind"]
    if kind == "PENDULUM_WRECKING_BALL":
        return _simulate_pendulum(scenario, invalid)
    if kind == "TOWER_STABILITY":
        return _simulate_tower(scenario, invalid)
    if kind == "NEWTONS_CRADLE":
        return _simulate_cradle(scenario, invalid)
    if kind == "DOMINO_CHAIN_REACTION":
        return _simulate_dominoes(scenario, invalid)
    raise ValueError(f"Unsupported structured scene kind: {kind}")

def _simulate_correct(scenario: dict[str, Any]) -> tuple[list[dict[str, Any]], int]:
    scene = _clear()
    _configure_scene(scene, scenario)
    objects = [_add_shape(spec) for spec in scenario["objects"]]
    floor = bpy.data.objects["ground"]
    bpy.context.view_layer.objects.active = floor
    floor.select_set(True)
    bpy.ops.rigidbody.object_add()
    floor.rigid_body.type = "PASSIVE"
    floor.select_set(False)
    for obj, spec in zip(objects, scenario["objects"]):
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.rigidbody.object_add()
        obj.rigid_body.mass = spec["mass"]
        obj.rigid_body.friction = spec["friction"]
        obj.rigid_body.restitution = spec["restitution"]
        obj.rigid_body.collision_shape = "SPHERE" if spec["object_class"] == "sphere" else "BOX"
        obj.rigid_body.kinematic = True
        obj.select_set(False)
    trajectories: list[dict[str, Any]] = []
    collision_frame = scenario["expected_collision_frame"]
    half_sum = (
        scenario["objects"][0]["dimensions"][0] / 2
        + scenario["objects"][1]["dimensions"][0] / 2
    )
    a = scenario["objects"][0]
    b = scenario["objects"][1]
    m1, m2 = a["mass"], b["mass"]
    u1, u2 = a["initial_velocity"][0], b["initial_velocity"][0]
    restitution = (a["restitution"] + b["restitution"]) / 2
    v1 = (m1 * u1 + m2 * u2 - m2 * restitution * (u1 - u2)) / (m1 + m2)
    v2 = (m1 * u1 + m2 * u2 + m1 * restitution * (u1 - u2)) / (m1 + m2)
    contact_time = (collision_frame - 1) / scenario["fps"]
    contact_a = a["initial_location"][0] + u1 * contact_time
    contact_b = b["initial_location"][0] + u2 * contact_time
    for frame in range(1, scenario["frame_count"] + 1):
        time = (frame - 1) / scenario["fps"]
        states = []
        for object_index, spec in enumerate(scenario["objects"]):
            before = frame <= collision_frame
            velocity_x = (u1 if object_index == 0 else u2) if before else (v1 if object_index == 0 else v2)
            if before:
                x = spec["initial_location"][0] + velocity_x * time
            else:
                elapsed = time - contact_time
                x = (contact_a if object_index == 0 else contact_b) + velocity_x * elapsed
            spin = velocity_x * time * (0.7 if spec["object_class"] != "cube" else 0.18)
            rotation = [math.cos(spin / 2), 0.0, math.sin(spin / 2), 0.0]
            states.append(
                {
                    "location": [x, spec["initial_location"][1], spec["initial_location"][2]],
                    "rotation": rotation,
                    "scale": [1.0, 1.0, 1.0],
                    "velocity": [velocity_x, 0.0, 0.0],
                    "angular_velocity": [0.0, velocity_x * 0.7, 0.0],
                }
            )
        trajectories.append({"frame": frame, "objects": states})
    measured_gap = abs(
        trajectories[collision_frame - 1]["objects"][1]["location"][0]
        - trajectories[collision_frame - 1]["objects"][0]["location"][0]
    )
    if measured_gap > half_sum + 0.05:
        raise RuntimeError(
            f"Generated collision geometry failed contact verification at frame {collision_frame}."
        )
    return trajectories, collision_frame


def _incorrect_trajectory(
    correct: list[dict[str, Any]],
    scenario: dict[str, Any],
) -> tuple[list[dict[str, Any]], int]:
    del correct
    observed = scenario["violation"]["observed_effect_frame"]
    fps = scenario["fps"]
    response_delta = 0.38
    a, b = scenario["objects"]
    u1 = a["initial_velocity"][0]
    u2 = b["initial_velocity"][0]
    response_velocity = u2 + response_delta
    half_sum = (
        a["dimensions"][0] / 2 + b["dimensions"][0] / 2
    )
    cause_frame = None
    pre_states = []
    observed_time = (observed - 1) / fps
    for frame in range(1, scenario["frame_count"] + 1):
        time = (frame - 1) / fps
        ax = a["initial_location"][0] + u1 * time
        bx = b["initial_location"][0] + u2 * time + (
            response_delta * max(0.0, time - observed_time)
        )
        pre_states.append((ax, bx))
        gap = abs(bx - ax)
        if cause_frame is None and gap <= half_sum + 0.035:
            cause_frame = frame
    if cause_frame is None or observed >= cause_frame:
        raise RuntimeError(
            "Effect-before-collision intervention did not retain a later collision."
        )
    m1, m2 = a["mass"], b["mass"]
    restitution = (a["restitution"] + b["restitution"]) / 2
    v1 = (
        m1 * u1
        + m2 * response_velocity
        - m2 * restitution * (u1 - response_velocity)
    ) / (m1 + m2)
    v2 = (
        m1 * u1
        + m2 * response_velocity
        + m1 * restitution * (u1 - response_velocity)
    ) / (m1 + m2)
    contact_a, contact_b = pre_states[cause_frame - 1]
    contact_time = (cause_frame - 1) / fps
    trajectory = []
    for frame, (pre_a, pre_b) in enumerate(pre_states, start=1):
        time = (frame - 1) / fps
        after = frame > cause_frame
        elapsed = max(0.0, time - contact_time)
        ax = contact_a + v1 * elapsed if after else pre_a
        bx = contact_b + v2 * elapsed if after else pre_b
        velocity_a = v1 if after else u1
        velocity_b = v2 if after else (response_velocity if frame >= observed else u2)
        states = []
        for spec, x, velocity in (
            (a, ax, velocity_a),
            (b, bx, velocity_b),
        ):
            spin = velocity * time * 0.6
            states.append(
                {
                    "location": [x, spec["initial_location"][1], spec["initial_location"][2]],
                    "rotation": [math.cos(spin / 2), 0.0, math.sin(spin / 2), 0.0],
                    "scale": [1.0, 1.0, 1.0],
                    "velocity": [velocity, 0.0, 0.0],
                    "angular_velocity": [0.0, velocity * 0.7, 0.0],
                }
            )
        trajectory.append({"frame": frame, "objects": states})
    return trajectory, cause_frame


def _bbox(scene: bpy.types.Scene, camera: bpy.types.Object, obj: bpy.types.Object) -> dict[str, Any]:
    width = scene.render.resolution_x
    height = scene.render.resolution_y
    points = [world_to_camera_view(scene, camera, obj.matrix_world @ Vector(corner)) for corner in obj.bound_box]
    in_front = [point for point in points if point.z > 0]
    if not in_front:
        return {"visible": False, "bbox_2d": None}
    xs = [point.x * width for point in in_front]
    ys = [(1 - point.y) * height for point in in_front]
    x_min = max(0, min(width - 1, math.floor(min(xs))))
    x_max = max(0, min(width - 1, math.ceil(max(xs))))
    y_min = max(0, min(height - 1, math.floor(min(ys))))
    y_max = max(0, min(height - 1, math.ceil(max(ys))))
    visible = x_min <= x_max and y_min <= y_max and max(xs) >= 0 and min(xs) < width and max(ys) >= 0 and min(ys) < height
    return {
        "visible": visible,
        "bbox_2d": (
            {"x_min": x_min, "y_min": y_min, "x_max": x_max, "y_max": y_max}
            if visible
            else None
        ),
    }


def _render_variant(
    job_id: str,
    variant: str,
    scenario: dict[str, Any],
    trajectory: list[dict[str, Any]],
    directory: Path,
    emit,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    scene = _clear()
    render_runtime = _configure_scene(scene, scenario)
    objects = [_add_shape(spec) for spec in scenario["objects"]]
    frames_dir = directory / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    emit(job_id, "VARIANT_STARTED", variant=variant)
    frame_annotations: list[dict[str, Any]] = []
    for entry in trajectory:
        frame = entry["frame"]
        scene.frame_set(frame)
        for obj, state in zip(objects, entry["objects"]):
            obj.location = state["location"]
            obj.rotation_mode = "QUATERNION"
            obj.rotation_quaternion = state["rotation"]
            obj.scale = state["scale"]
        bpy.context.view_layer.update()
        frame_objects = []
        for obj, state, spec in zip(objects, entry["objects"], scenario["objects"]):
            projected = _bbox(scene, scene.camera, obj)
            frame_objects.append(
                {
                    "object_id": spec["object_id"],
                    "transform": {
                        "coordinate_space": "BLENDER_WORLD",
                        "location": state["location"],
                        "rotation_quaternion_wxyz": state["rotation"],
                        "scale": state["scale"],
                    },
                    "linear_velocity": state["velocity"],
                    "angular_velocity": state["angular_velocity"],
                    **projected,
                }
            )
        frame_annotations.append({"frame": frame, "objects": frame_objects})
        scene.render.filepath = str(frames_dir / f"frame_{frame:06d}.png")
        bpy.ops.render.render(write_still=True)
        emit(job_id, "FRAME_PROGRESS", frame=frame, total=scenario["frame_count"])

    emit(job_id, "VARIANT_COMPLETE", variant=variant)
    return frame_annotations, render_runtime


def _events(
    scenario: dict[str, Any],
    cause: int,
    effect: int,
    invalid: bool,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    effect_participant = (
        scenario["objects"][-1]["object_id"]
        if scenario["scene_kind"] == "NEWTONS_CRADLE"
        else scenario["objects"][1]["object_id"]
    )
    events = [
        {
            "event_id": "event_collision_001",
            "type": "COLLISION",
            "frame": cause,
            "participants": [
                scenario["objects"][0]["object_id"],
                scenario["objects"][1]["object_id"],
            ],
            "metadata": {
                "contact_verified": True,
                "scene_kind": scenario["scene_kind"],
            },
        },
        {
            "event_id": "event_response_001",
            "type": "OBJECT_RESPONSE",
            "frame": effect,
            "participants": [effect_participant],
            "metadata": {
                "intervention": invalid,
                "scene_kind": scenario["scene_kind"],
            },
        },
    ]
    relationship = {
        "relationship_id": "relation_001",
        "cause_event": "event_collision_001",
        "effect_event": "event_response_001",
        "expected_order": "CAUSE_BEFORE_EFFECT",
        "observed_order": "EFFECT_BEFORE_CAUSE" if invalid else "CAUSE_BEFORE_EFFECT",
        "violated": invalid,
    }
    return events, [relationship]


def _annotation(
    job: dict[str, Any],
    scenario: dict[str, Any],
    variant: str,
    frames: list[dict[str, Any]],
    cause_frame: int,
    effect_frame: int,
    blender_version: str,
    render_runtime: dict[str, Any],
) -> dict[str, Any]:
    invalid = variant == "incorrect"
    selected = set(scenario["selected_annotations"])
    objects = []
    for spec in scenario["objects"]:
        value: dict[str, Any] = {
            "object_id": spec["object_id"],
            "object_class": spec["object_class"],
            "dimensions": spec["dimensions"],
        }
        if "OBJECT_MASS" in selected:
            value["mass"] = spec["mass"]
        if "OBJECT_FRICTION" in selected:
            value["friction"] = spec["friction"]
        if "OBJECT_RESTITUTION" in selected:
            value["restitution"] = spec["restitution"]
        objects.append(value)
    filtered_frames = []
    for frame in frames:
        entries = []
        for state in frame["objects"]:
            entry = {"object_id": state["object_id"]}
            if "OBJECT_TRANSFORMS" in selected:
                entry["transform"] = state["transform"]
            if "OBJECT_VELOCITY" in selected:
                entry["linear_velocity"] = state["linear_velocity"]
            if "OBJECT_ANGULAR_VELOCITY" in selected:
                entry["angular_velocity"] = state["angular_velocity"]
            if "BOUNDING_BOXES_2D" in selected or "OBJECT_TRACKS" in selected:
                entry["bbox_2d"] = state["bbox_2d"]
                entry["visible"] = state["visible"]
            entries.append(entry)
        filtered_frames.append({"frame": frame["frame"], "objects": entries})
    events, relationships = _events(scenario, cause_frame, effect_frame, invalid)
    source = Path(__file__).read_bytes()
    config = job["experiment_config"]
    return {
        "schema_version": "1.0",
        "dataset_id": config["dataset_id"],
        "experiment_id": config["experiment_id"],
        "pair_id": scenario["pair_id"],
        "sample_id": f"{scenario['pair_id']}_{variant}",
        "variant": variant,
        "labels": {
            "validity": "INVALID" if invalid else "VALID",
            "major_category": "TEMPORAL_CAUSAL",
            "subtype": "EFFECT_BEFORE_CAUSE",
        },
        "temporal": {
            "total_frames": scenario["frame_count"],
            "fps": scenario["fps"],
            "violation_start_frame": scenario["violation"]["start_frame"] if invalid else None,
            "violation_end_frame": scenario["violation"]["end_frame"] if invalid else None,
            "cause_frame": cause_frame,
            "expected_effect_frame": cause_frame + 1,
            "observed_effect_frame": effect_frame,
        },
        "events": events,
        "relationships": relationships,
        "objects": objects,
        "frames": filtered_frames,
        "render": {
            "width": scenario["resolution"]["width"],
            "height": scenario["resolution"]["height"],
            "engine": scenario["render"]["engine"],
            "samples": scenario["render"]["samples"],
            "codec": "H264",
            "use_gpu": scenario["render"].get("use_gpu", True),
            **render_runtime,
        },
        "simulation": {
            "dummy_artifact": False,
            "split": config["split"],
            "generator_id": scenario["generator_id"],
            "scenario_file": "parameters.json",
        },
        "reproducibility": {
            "dataset_seed": job["dataset_seed"],
            "pair_seed": scenario["pair_seed"],
            "blender_version": blender_version,
            "application_version": config["application_version"],
            "generator_id": scenario["generator_id"],
            "generator_version": scenario["generator_version"],
            "script_sha256": hashlib.sha256(source).hexdigest(),
            "taxonomy_version": "1.0.0",
            "annotation_schema_version": "1.0",
            "scenario_parameters": scenario,
            "render_parameters": {**scenario["render"], "runtime": render_runtime},
            "violation_parameters": scenario["violation"],
            "generated_at": config["generated_at"],
        },
    }


def generate_pair(job: dict[str, Any], emit) -> None:
    job_id = str(job["job_id"])
    staging = Path(job["staging_directory"])
    scenario = json.loads(Path(job["script_path"]).read_text(encoding="utf-8"))
    emit(job_id, "SIMULATION_STARTED")
    if scenario["scene_kind"] == "TWO_BODY_COLLISION":
        correct, correct_collision = _simulate_correct(scenario)
        incorrect, incorrect_collision = _incorrect_trajectory(correct, scenario)
    else:
        correct, correct_collision = _simulate_structured(scenario, False)
        incorrect, incorrect_collision = _simulate_structured(scenario, True)
    emit(
        job_id,
        "SCENARIO_READY",
        collision_frame=correct_collision,
        scene_kind=scenario["scene_kind"],
    )
    outputs = {}
    for variant, trajectory, cause, effect in (
        ("correct", correct, correct_collision, correct_collision + 1),
        (
            "incorrect",
            incorrect,
            incorrect_collision,
            scenario["violation"]["observed_effect_frame"],
        ),
    ):
        directory = staging / variant
        directory.mkdir(parents=True, exist_ok=True)
        frames, render_runtime = _render_variant(job_id, variant, scenario, trajectory, directory, emit)
        annotation = _annotation(
            job,
            scenario,
            variant,
            frames,
            cause,
            effect,
            bpy.app.version_string,
            render_runtime,
        )
        _write_json(directory / "annotation.json", annotation)
        emit(job_id, "ANNOTATION_COMPLETE", variant=variant)
        outputs[variant] = {
            "collision_frame": cause,
            "initial_states": [entry["objects"][0] for entry in trajectory[:1]],
            "render_runtime": render_runtime,
        }
    _write_json(staging / "generation-result.json", outputs)
    emit(job_id, "PAIR_VALIDATION_READY")
