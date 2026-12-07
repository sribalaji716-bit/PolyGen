from pathlib import Path
from uuid import uuid4
from urllib.parse import urljoin, urlparse
from urllib.request import urlopen

from gradio_client import Client, handle_file


class ImageTo3DGenerator:

    def __init__(self, client: Client | None = None):
        self.space_id = "frogleo/Image-to-3D"
        self.client = client

    def _get_client(self):
        if self.client is None:
            self.client = Client(self.space_id)
        return self.client

    def generate(self, image_path: Path, output_dir: Path) -> Path:
        image_path = Path(image_path)

        if not image_path.is_file():
            raise FileNotFoundError(f"Input image not found: {image_path}")

        if image_path.suffix.lower() not in {".png", ".jpg", ".jpeg"}:
            raise ValueError("Only PNG and JPG images are supported.")

        output_dir = Path(output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)

        client = self._get_client()

        result = client.predict(
            image=handle_file(str(image_path.resolve())),
            steps=5,
            guidance_scale=5.5,
            seed=1234,
            octree_resolution=128,
            num_chunks=8000,
            target_face_num=5000,
            randomize_seed=False,
            api_name="/gen_shape"
        )

        if not isinstance(result, (tuple, list)) or len(result) < 3:
            raise RuntimeError("Unexpected response from Image-to-3D API.")

        glb_path = result[2]

        if not isinstance(glb_path, str) or not glb_path.lower().endswith(".glb"):
            raise RuntimeError("Image-to-3D API did not return a valid GLB path.")

        base_url = client.src
        download_url = urljoin(base_url.rstrip("/") + "/", glb_path)

        base = urlparse(base_url)
        target = urlparse(download_url)

        if target.scheme != "https" or target.netloc != urlparse(base_url).netloc:
            raise RuntimeError("Invalid GLB download URL returned by provider.")

        with urlopen(download_url, timeout=120) as response:
            data = response.read()

        if len(data) < 12 or data[:4] != b"glTF":
            raise RuntimeError("Downloaded file is not a valid GLB asset.")

        destination = output_dir / f"polygen_image_{uuid4().hex[:12]}.glb"
        destination.write_bytes(data)

        return destination
