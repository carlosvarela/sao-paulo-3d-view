#!/usr/bin/env python3
"""Build a compact, local 3D scene from an OpenStreetMap XML extract."""

import json
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
LON0, LAT0 = -46.6969299, -23.6115854
METRES_PER_DEGREE = 111_320
SCALE_X = METRES_PER_DEGREE * math.cos(math.radians(LAT0))
SCALE_Z = METRES_PER_DEGREE


def local(lon, lat):
    return [round((lon - LON0) * SCALE_X), round((LAT0 - lat) * SCALE_Z)]


def main(source):
    root = ET.parse(source).getroot()
    nodes = {
        node.attrib["id"]: (float(node.attrib["lon"]), float(node.attrib["lat"]))
        for node in root.findall("node")
    }
    scene = {"center": [LON0, LAT0], "buildings": [], "roads": [], "green": [], "water": []}
    for way in root.findall("way"):
        tags = {tag.attrib["k"]: tag.attrib["v"] for tag in way.findall("tag")}
        refs = [nd.attrib["ref"] for nd in way.findall("nd")]
        coords = [local(*nodes[ref]) for ref in refs if ref in nodes]
        if len(coords) < 2:
            continue
        closed = len(coords) >= 4 and coords[0] == coords[-1]
        if "building" in tags and closed and tags.get("building:part") is None:
            levels = tags.get("building:levels") or tags.get("levels")
            height = tags.get("height")
            try:
                metres = float(height.replace("m", "").strip()) if height else float(levels) * 3.5 if levels else 12
            except ValueError:
                metres = float(levels) * 3.5 if levels and levels.isnumeric() else 12
            if tags.get("name") == "Tower Bridge Corporate":
                metres = float(height.replace("m", "").strip()) if height else 95
            scene["buildings"].append({"h": round(max(5, min(260, metres)), 1), "p": coords[:-1], "name": tags.get("name", "")})
        elif "highway" in tags and len(coords) >= 2:
            highway = tags["highway"]
            if highway not in {"footway", "path", "steps", "cycleway", "pedestrian", "service", "track"}:
                scene["roads"].append([highway, coords])
        elif closed and (tags.get("leisure") in {"park", "garden", "pitch", "nature_reserve"} or tags.get("landuse") in {"grass", "forest", "recreation_ground", "village_green", "meadow"} or tags.get("natural") in {"wood", "grassland", "scrub"}):
            scene["green"].append(coords[:-1])
        elif closed and (tags.get("natural") == "water" or tags.get("waterway") == "riverbank"):
            scene["water"].append(coords[:-1])
    target = HERE / "scene.json"
    target.write_text(json.dumps(scene, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"Wrote {target}: {len(scene['buildings']):,} buildings, {len(scene['roads']):,} roads, {len(scene['green']):,} green spaces, {len(scene['water']):,} water polygons")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 sao-paulo/build_scene.py area.osm")
    main(Path(sys.argv[1]))
