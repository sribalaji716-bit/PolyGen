
from pydantic import BaseModel
from enum import Enum


class JobStatus(str, Enum):
    pending = "pending"
    processing = "processing"
    completed = "completed"
    failed = "failed"


class GenerationJob(BaseModel):
    job_id: str
    prompt: str
    status: JobStatus = JobStatus.pending
    asset_path: str | None = None
    error_message: str | None = None
    generation_type: str = "text"
    image_path: str | None = None


class JobStatusUpdate(BaseModel):
    status: JobStatus
