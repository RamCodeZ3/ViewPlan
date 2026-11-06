import json
import struct
from pathlib import Path
from typing import Any

GLB_MAGIC = 0x46546C67
JSON_CHUNK = 0x4E4F534A


def read_gltf_json(path: Path) -> dict[str, Any]:
    data = path.read_bytes()
    magic, version, _ = struct.unpack_from("<III", data, 0)
    assert magic == GLB_MAGIC, "not a GLB file"
    assert version == 2
    length, chunk_type = struct.unpack_from("<II", data, 12)
    assert chunk_type == JSON_CHUNK
    document: dict[str, Any] = json.loads(data[20 : 20 + length])
    return document


def position_bounds(document: dict[str, Any]) -> tuple[list[float], list[float]]:
    accessors = document["accessors"]
    lows, highs = [], []
    for mesh in document["meshes"]:
        for primitive in mesh["primitives"]:
            accessor = accessors[primitive["attributes"]["POSITION"]]
            lows.append(accessor["min"])
            highs.append(accessor["max"])
    return [min(v[i] for v in lows) for i in range(3)], [max(v[i] for v in highs) for i in range(3)]


def extras_by_node(document: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {node["name"]: node.get("extras", {}) for node in document["nodes"]}
