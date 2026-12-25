
import logging
from pathlib import Path

from backend.generation.huggingface_generator import HuggingFaceGenerator
from backend.generation.image_to_3d_generator import ImageTo3DGenerator
from backend.schemas.job import JobStatus
from backend.services.job_service import (
    get_job,
    update_job_status
)
from backend.services.mesh_optimization_service import optimize_glb

logger = logging.getLogger(__name__)

OUTPUT_DIR = (
    Path(__file__).resolve().parents[1]
    / "storage"
    / "generated"
)


def get_public_error_message(error: Exception) -> str:
    error_text = str(error).lower()

    if "text to 3d is disable" in error_text or "enable it by" in error_text:
        return (
            "The 3D generation provider is currently unavailable. "
            "Please try again later."
        )

    if "timeout" in error_text or "timed out" in error_text:
        return (
            "The 3D generation provider timed out. "
            "Please try again."
        )

    return "3D generation failed. Please try again later."


def run_generation(job_id: str, generator=None):
    job = get_job(job_id)

    if job is None:
        logger.error("Generation job not found: %s", job_id)
        return

    try:
        update_job_status(job_id, JobStatus.processing)

        if generator is None:
            generator = HuggingFaceGenerator()

        asset_path = generator.generate(job.prompt, OUTPUT_DIR)

        original_asset_path = Path(asset_path)
        optimized_asset_path = optimize_glb(original_asset_path)

        final_asset_path = (
            optimized_asset_path
            if optimized_asset_path is not None
            else original_asset_path
        )

        update_job_status(
            job_id,
            JobStatus.completed,
            final_asset_path.as_posix()
        )

        logger.info("Text generation completed: %s", job_id)

    except Exception as exc:
        logger.exception("Text generation failed: %s", job_id)

        update_job_status(
            job_id,
            JobStatus.failed,
            error_message=get_public_error_message(exc)
        )


def run_image_generation(job_id: str, generator=None):
    job = get_job(job_id)

    if job is None:
        logger.error("Image generation job not found: %s", job_id)
        return

    if not job.image_path:
        logger.error("Image path missing for job: %s", job_id)
        update_job_status(
            job_id,
            JobStatus.failed,
            error_message="Uploaded image not found."
        )
        return

    try:
        update_job_status(job_id, JobStatus.processing)

        if generator is None:
            generator = ImageTo3DGenerator()

        asset_path = generator.generate(
            Path(job.image_path),
            OUTPUT_DIR
        )

        original_asset_path = Path(asset_path)
        optimized_asset_path = optimize_glb(original_asset_path)

        final_asset_path = (
            optimized_asset_path
            if optimized_asset_path is not None
            else original_asset_path
        )

        update_job_status(
            job_id,
            JobStatus.completed,
            final_asset_path.as_posix()
        )

        logger.info("Image generation completed: %s", job_id)

    except Exception as exc:
        logger.exception("Image generation failed: %s", job_id)

        update_job_status(
            job_id,
            JobStatus.failed,
            error_message=get_public_error_message(exc)
        )
