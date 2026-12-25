
import logging
from pathlib import Path

import open3d as o3d

logger = logging.getLogger(__name__)


def optimize_glb(
    asset_path: str | Path,
    target_triangles: int = 2500,
) -> Path | None:
    """
    Create an optimized GLB using Quadric Error Metrics.

    The original asset is never overwritten.
    Returns the optimized path on success, otherwise None.
    """

    source = Path(asset_path)

    if not source.is_file():
        logger.warning("GLB not found; skipping optimization: %s", source)
        return None

    if source.suffix.lower() != ".glb":
        logger.warning("Unsupported asset format: %s", source)
        return None

    try:
        mesh = o3d.io.read_triangle_mesh(str(source))

        if mesh.is_empty() or len(mesh.triangles) == 0:
            logger.warning("GLB contains no usable triangles: %s", source)
            return None

        original_triangles = len(mesh.triangles)

        if original_triangles <= target_triangles:
            logger.info("Mesh already below target; skipping optimization.")
            return None

        optimized = mesh.simplify_quadric_decimation(
            target_number_of_triangles=target_triangles
        )

        if optimized.is_empty() or len(optimized.triangles) == 0:
            logger.warning("Optimization produced an empty mesh.")
            return None

        optimized.compute_vertex_normals()

        output = source.with_name(
            f"{source.stem}_optimized.glb"
        )

        success = o3d.io.write_triangle_mesh(
            str(output),
            optimized,
            write_vertex_normals=True,
        )

        if not success or not output.is_file():
            logger.warning("Optimized GLB export failed.")
            return None

        logger.info(
            "Mesh optimized: %s -> %s triangles",
            original_triangles,
            len(optimized.triangles),
        )

        return output

    except Exception:
        logger.exception("Mesh optimization failed: %s", source)
        return None
