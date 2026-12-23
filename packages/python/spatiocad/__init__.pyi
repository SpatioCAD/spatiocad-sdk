from pathlib import Path
from typing import Any, Optional, Sequence, Union

DEFAULT_ACTIVATE_ENDPOINT: str
KEYLESS_DEMO_INFO_MESSAGE: str

class SpatioCadError(RuntimeError): ...

class SpatioCadDocument:
    def __enter__(self) -> SpatioCadDocument: ...
    def __exit__(self, *args: Any) -> None: ...
    def inspect(self) -> dict[str, Any]: ...
    def exec(self, command: str, params: Optional[dict[str, Any]] = None) -> Any: ...
    def export(self, format_or_name: str = "dxf") -> bytes: ...
    def close(self) -> None: ...

class BimEditor:
    api_key: Optional[str]
    base_url: str
    preset: str
    access_mode: str
    country: Optional[str]
    theme: str
    lang: str
    view_mode: Optional[str]
    features: Optional[Union[Sequence[str], str]]
    sample: bool
    height: int

    def __init__(
        self,
        *,
        api_key: Optional[str] = None,
        base_url: str = "https://spatiocad.com/embed/",
        preset: str = "floor-plan",
        access_mode: str = "ro",
        country: Optional[str] = None,
        theme: str = "dark",
        lang: str = "en",
        view_mode: Optional[str] = None,
        features: Optional[Union[Sequence[str], str]] = None,
        sample: bool = True,
        height: int = 680,
    ) -> None: ...
    def embed_url(self) -> str: ...
    def render_html(self, *, element_id: str = "spatiocad-bim-editor") -> str: ...
    def _repr_html_(self) -> str: ...
    def to_streamlit(self) -> Any: ...
    def open_window(self, title: str = "SpatioCAD BIM Editor", width: int = 1280, height: int = 800) -> None: ...

def version(library_path: Optional[str] = None) -> str: ...
def init(
    api_key: Optional[str] = None,
    *,
    bundle_id: Optional[str] = None,
    origin: Optional[str] = None,
    cache_dir: Optional[str] = None,
    endpoint: str = ...,
    library_path: Optional[str] = None,
) -> dict[str, Any]: ...
def license_status(library_path: Optional[str] = None) -> dict[str, Any]: ...
def open_bytes(name: str, data: Union[bytes, bytearray], library_path: Optional[str] = None) -> SpatioCadDocument: ...
def open_drawing(path: Union[str, Path], library_path: Optional[str] = None) -> SpatioCadDocument: ...
def new_drawing(metric: bool = True, library_path: Optional[str] = None) -> SpatioCadDocument: ...
def build_embed_url(
    *,
    api_key: Optional[str] = None,
    include_api_key_in_url: bool = False,
    base_url: str = "https://spatiocad.com/embed/",
    preset: Optional[str] = "floor-plan",
    access_mode: str = "ro",
    country: Optional[str] = None,
    theme: Optional[str] = "dark",
    lang: Optional[str] = None,
    view_mode: Optional[str] = None,
    sample: Optional[bool] = None,
    persist: Optional[bool] = None,
    library_path: Optional[str] = None,
) -> str: ...
