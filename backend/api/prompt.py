
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    HTTPException,
    BackgroundTasks,
    UploadFile,
    File
)
from fastapi.responses import FileResponse

from backend.schemas.prompt import PromptRequest
from backend.schemas.job import GenerationJob, JobStatusUpdate
from backend.services.job_service import (
    create_job,
    get_job,
    update_job_status
)
from backend.services.generation_service import (
    run_generation,
    run_image_generation
)


router = APIRouter()

MAX_IMAGE_SIZE = 10 * 1024 * 1024

UPLOAD_DIR = (
    Path(__file__).resolve().parents[1]
    / "storage"
    / "uploads"
)


@router.post("/generate", response_model=GenerationJob)
def generate_asset(
    request: PromptRequest,
    background_tasks: BackgroundTasks
):
    job = create_job(request.prompt)

    background_tasks.add_task(
        run_generation,
        job.job_id
    )

    return job


@router.post("/generate/image", response_model=GenerationJob)
async def generate_asset_from_image(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...)
):
    image_data = await file.read(MAX_IMAGE_SIZE + 1)
    await file.close()

    if not image_data:
        raise HTTPException(
            status_code=400,
            detail="Uploaded image is empty."
        )

    if len(image_data) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image size must not exceed 10 MB."
        )

    if image_data.startswith(b"\x89PNG\r\n\x1a\n"):
        extension = ".png"
        content_type = "image/png"

    elif image_data.startswith(b"\xff\xd8\xff"):
        extension = ".jpg"
        content_type = "image/jpeg"

    else:
        raise HTTPException(
            status_code=400,
            detail="Only valid PNG and JPEG images are supported."
        )

    if file.content_type not in (content_type, "application/octet-stream"):
        raise HTTPException(
            status_code=400,
            detail="Image content type does not match the uploaded file."
        )

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    image_path = (
        UPLOAD_DIR / f"{uuid4().hex}{extension}"
    ).resolve()

    image_path.write_bytes(image_data)

    try:
        job = create_job(
            prompt="Image-to-3D upload",
            generation_type="image",
            image_path=str(image_path)
        )

    except Exception:
        image_path.unlink(missing_ok=True)
        raise

    background_tasks.add_task(
        run_image_generation,
        job.job_id
    )

    return job


@router.get("/status/{job_id}", response_model=GenerationJob)
def get_generation_status(job_id: str):
    job = get_job(job_id)

    if not job:
        raise HTTPException(
            status_code=404,
            detail="Generation job not found"
        )

    return job


@router.patch("/status/{job_id}", response_model=GenerationJob)
def update_generation_status(
    job_id: str,
    request: JobStatusUpdate
):
    job = update_job_status(
        job_id,
        request.status
    )

    if not job:
        raise HTTPException(
            status_code=404,
            detail="Generation job not found"
        )

    return job


@router.get("/download/{job_id}")
def download_generated_asset(job_id: str):

    job = get_job(job_id)

    if not job:
        raise HTTPException(
            status_code=404,
            detail="Generation job not found"
        )

    if job.status != "completed":
        raise HTTPException(
            status_code=400,
            detail="3D generation is not completed yet"
        )

    if not job.asset_path:
        raise HTTPException(
            status_code=404,
            detail="Generated asset path not found"
        )

    output_dir = (
        Path(__file__).resolve().parents[1]
        / "storage"
        / "generated"
    ).resolve()

    asset_path = Path(job.asset_path).resolve()

    if (
        asset_path.suffix.lower() != ".glb"
        or not asset_path.is_relative_to(output_dir)
        or not asset_path.is_file()
    ):
        raise HTTPException(
            status_code=404,
            detail="Valid GLB asset not found"
        )

    return FileResponse(
        path=asset_path,
        media_type="model/gltf-binary",
        filename=f"polygen_{job_id}.glb"
    )
