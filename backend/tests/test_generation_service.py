from pathlib import Path
from unittest.mock import Mock

from backend.schemas.job import JobStatus
from backend.services.job_service import create_job, get_job
from backend.services.generation_service import (
    run_generation,
    get_public_error_message,
)


def test_generation_success():
    job = create_job("A futuristic sports car")

    fake_generator = Mock()
    fake_generator.generate.return_value = Path("generated/car.glb")

    run_generation(job.job_id, fake_generator)

    updated_job = get_job(job.job_id)

    assert updated_job.status == JobStatus.completed
    assert updated_job.asset_path == "generated/car.glb"
    assert updated_job.error_message is None


def test_generation_failure():
    job = create_job("A futuristic sports car")

    fake_generator = Mock()
    fake_generator.generate.side_effect = RuntimeError(
        "Mock generation failure"
    )

    run_generation(job.job_id, fake_generator)

    updated_job = get_job(job.job_id)

    assert updated_job.status == JobStatus.failed
    assert updated_job.asset_path is None
    assert updated_job.error_message == (
        "3D generation failed. Please try again later."
    )


def test_provider_disabled_error_message():
    message = get_public_error_message(
        RuntimeError(
            "Text to 3D is disable. Please enable it by python gradio_app.py"
        )
    )

    assert message == (
        "The 3D generation provider is currently unavailable. "
        "Please try again later."
    )


def test_timeout_error_message():
    message = get_public_error_message(
        TimeoutError("Request timed out")
    )

    assert message == (
        "The 3D generation provider timed out. "
        "Please try again."
    )


def test_invalid_job_id():
    fake_generator = Mock()

    run_generation("invalid-job-id", fake_generator)

    fake_generator.generate.assert_not_called()
