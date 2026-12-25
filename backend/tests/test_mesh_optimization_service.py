
from pathlib import Path

import open3d as o3d
import trimesh

from backend.services.mesh_optimization_service import optimize_glb


def create_test_glb(path: Path):
    mesh = trimesh.creation.icosphere(subdivisions=3, radius=1.0)
    mesh.export(str(path), file_type="glb")


def test_optimize_glb_success(tmp_path):
    source = tmp_path / "sample.glb"
    create_test_glb(source)

    original = o3d.io.read_triangle_mesh(str(source))
    original_triangles = len(original.triangles)

    result = optimize_glb(source, target_triangles=500)

    assert result is not None
    assert result.exists()
    assert source.exists()
    optimized = trimesh.load(str(result), force="scene")
    optimized_triangles = sum(
        len(mesh.faces)
        for mesh in optimized.geometry.values()
    )

    assert optimized_triangles <= original_triangles
    assert optimized_triangles > 0


def test_optimize_glb_missing_file(tmp_path):
    missing = tmp_path / "missing.glb"

    result = optimize_glb(missing)

    assert result is None


def test_optimize_glb_unsupported_format(tmp_path):
    source = tmp_path / "sample.obj"
    source.write_text("test")

    result = optimize_glb(source)

    assert result is None
