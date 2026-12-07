from pathlib import Path
from unittest.mock import Mock

import pytest

from backend.generation.image_to_3d_generator import ImageTo3DGenerator


class FakeResponse:
    def __init__(self, data):
        self.data = data

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def read(self):
        return self.data


def test_generate_creates_valid_glb(tmp_path, monkeypatch):
    image = tmp_path / "dragon.png"
    image.write_bytes(b"fake-image")

    mock_client = Mock()
    mock_client.src = "https://frogleo-image-to-3d.hf.space"
    mock_client.predict.return_value = (
        "preview",
        {"value": "mesh.obj"},
        "/static/test/white_mesh.glb",
        "/static/test/white_mesh.obj"
    )

    monkeypatch.setattr(
        "backend.generation.image_to_3d_generator.urlopen",
        lambda url, timeout: FakeResponse(b"glTF" + b"\x00" * 20)
    )

    generator = ImageTo3DGenerator(client=mock_client)

    result = generator.generate(image, tmp_path / "generated")

    assert result.exists()
    assert result.suffix == ".glb"
    assert result.read_bytes().startswith(b"glTF")
    mock_client.predict.assert_called_once()


def test_missing_image_fails(tmp_path):
    generator = ImageTo3DGenerator(client=Mock())

    with pytest.raises(FileNotFoundError):
        generator.generate(tmp_path / "missing.png", tmp_path)


def test_unsupported_image_format_fails(tmp_path):
    image = tmp_path / "document.pdf"
    image.write_bytes(b"fake")

    generator = ImageTo3DGenerator(client=Mock())

    with pytest.raises(ValueError):
        generator.generate(image, tmp_path)


def test_invalid_glb_response_fails(tmp_path, monkeypatch):
    image = tmp_path / "dragon.png"
    image.write_bytes(b"fake-image")

    mock_client = Mock()
    mock_client.src = "https://frogleo-image-to-3d.hf.space"
    mock_client.predict.return_value = (
        "preview",
        {},
        "/static/test/model.glb",
        "/static/test/model.obj"
    )

    monkeypatch.setattr(
        "backend.generation.image_to_3d_generator.urlopen",
        lambda url, timeout: FakeResponse(b"not-a-glb")
    )

    generator = ImageTo3DGenerator(client=mock_client)

    with pytest.raises(RuntimeError, match="valid GLB"):
        generator.generate(image, tmp_path / "generated")


def test_invalid_download_host_is_rejected(tmp_path):
    image = tmp_path / "dragon.png"
    image.write_bytes(b"fake-image")

    mock_client = Mock()
    mock_client.src = "https://frogleo-image-to-3d.hf.space"
    mock_client.predict.return_value = (
        "preview",
        {},
        "https://evil.example/model.glb",
        "/model.obj"
    )

    generator = ImageTo3DGenerator(client=mock_client)

    with pytest.raises(RuntimeError, match="Invalid GLB download URL"):
        generator.generate(image, tmp_path / "generated")
