from __future__ import annotations

import ctypes
import json
import os
from pathlib import Path
from typing import Any, Optional, Union

from .ffi import SpatioCadFfi

DEFAULT_ACTIVATE_ENDPOINT = "https://spatiocad.com/api/sdk/activate"

_DEFAULT_FFI: Optional[SpatioCadFfi] = None


class SpatioCadError(RuntimeError):
    """Raised when SpatioCAD SDK initialization, licensing, or CAD operation fails."""


def _get_ffi(library_path: Optional[str] = None) -> SpatioCadFfi:
    global _DEFAULT_FFI
    if _DEFAULT_FFI is None or library_path is not None:
        _DEFAULT_FFI = SpatioCadFfi(library_path=library_path)
    return _DEFAULT_FFI


def _require_api_key(api_key: Optional[str]) -> str:
    resolved = (api_key if api_key is not None else os.environ.get("SPATIOCAD_API_KEY", "")).strip()
    if not resolved:
        raise SpatioCadError(
            "ERR_LICENSE_REQUIRED: api_key is required. Obtain an SDK key at https://spatiocad.com/account"
        )
    return resolved


def version(library_path: Optional[str] = None) -> str:
    ffi = _get_ffi(library_path)
    raw = ffi.lib.spatiocad_version()
    return raw.decode("utf-8") if raw else "0.0.0"


def init(
    api_key: Optional[str] = None,
    *,
    bundle_id: Optional[str] = None,
    origin: Optional[str] = None,
    cache_dir: Optional[str] = None,
    endpoint: str = DEFAULT_ACTIVATE_ENDPOINT,
    library_path: Optional[str] = None,
) -> dict[str, Any]:
    key = _require_api_key(api_key)
    ffi = _get_ffi(library_path)
    cfg: dict[str, Any] = {"apiKey": key, "endpoint": endpoint}
    if bundle_id:
        cfg["bundleId"] = bundle_id
    if origin:
        cfg["origin"] = origin
    if cache_dir:
        cfg["cacheDir"] = cache_dir

    rc = ffi.lib.spatiocad_init(json.dumps(cfg).encode("utf-8"))
    if rc != 0:
        raise SpatioCadError(ffi.last_error())
    return license_status(library_path=library_path)


def license_status(library_path: Optional[str] = None) -> dict[str, Any]:
    ffi = _get_ffi(library_path)
    raw = ffi.take_owned_string(ffi.lib.spatiocad_license_status_json())
    if not raw:
        raise SpatioCadError(ffi.last_error())
    return json.loads(raw)


class SpatioCadDocument:
    def __init__(self, ffi: SpatioCadFfi, handle: int) -> None:
        self._ffi = ffi
        self._handle: Optional[int] = handle

    def __enter__(self) -> "SpatioCadDocument":
        return self

    def __exit__(self, *_args: Any) -> None:
        self.close()

    def __del__(self) -> None:
        try:
            self.close()
        except Exception:
            pass

    def _require_handle(self) -> int:
        if not self._handle:
            raise SpatioCadError("SpatioCadDocument is closed")
        return self._handle

    def inspect(self) -> dict[str, Any]:
        h = self._require_handle()
        raw = self._ffi.take_owned_string(self._ffi.lib.spatiocad_doc_inspect_json(h))
        if raw is None:
            raise SpatioCadError(self._ffi.last_error())
        return json.loads(raw)

    def exec(self, command: str, params: Optional[dict[str, Any]] = None) -> Any:
        h = self._require_handle()
        if not command or not command.strip():
            raise ValueError("command must not be empty")
        params_ptr = json.dumps(params).encode("utf-8") if params is not None else None
        raw = self._ffi.take_owned_string(
            self._ffi.lib.spatiocad_doc_exec_json(h, command.encode("utf-8"), params_ptr)
        )
        if raw is None:
            raise SpatioCadError(self._ffi.last_error())
        return json.loads(raw)

    def export(self, format_or_name: str = "dxf") -> bytes:
        h = self._require_handle()
        out_ptr = ctypes.POINTER(ctypes.c_uint8)()
        out_len = ctypes.c_size_t(0)
        rc = self._ffi.lib.spatiocad_doc_export(
            h,
            format_or_name.encode("utf-8"),
            ctypes.byref(out_ptr),
            ctypes.byref(out_len),
        )
        if rc != 0:
            raise SpatioCadError(self._ffi.last_error())
        try:
            size = out_len.value
            if not out_ptr or size == 0:
                return b""
            return ctypes.string_at(out_ptr, size)
        finally:
            if out_ptr and out_len.value > 0:
                self._ffi.lib.spatiocad_free_bytes(out_ptr, out_len.value)

    def close(self) -> None:
        if self._handle:
            self._ffi.lib.spatiocad_doc_close(self._handle)
            self._handle = None


def open_bytes(name: str, data: Union[bytes, bytearray], library_path: Optional[str] = None) -> SpatioCadDocument:
    ffi = _get_ffi(library_path)
    raw = bytes(data)
    if not raw:
        raise ValueError("data must not be empty")
    buf = (ctypes.c_uint8 * len(raw)).from_buffer_copy(raw)
    handle = ffi.lib.spatiocad_doc_open_bytes(name.encode("utf-8"), buf, len(raw))
    if not handle:
        raise SpatioCadError(ffi.last_error())
    return SpatioCadDocument(ffi, handle)


def open_drawing(path: Union[str, Path], library_path: Optional[str] = None) -> SpatioCadDocument:
    p = Path(path)
    return open_bytes(p.name, p.read_bytes(), library_path=library_path)


def new_drawing(metric: bool = True, library_path: Optional[str] = None) -> SpatioCadDocument:
    ffi = _get_ffi(library_path)
    handle = ffi.lib.spatiocad_doc_new(1 if metric else 0)
    if not handle:
        raise SpatioCadError(ffi.last_error())
    return SpatioCadDocument(ffi, handle)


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
) -> str:
    key = _require_api_key(api_key)
    ffi = _get_ffi(library_path)
    opts: dict[str, Any] = {
        "baseUrl": base_url,
        "apiKey": key,
        "includeApiKeyInUrl": include_api_key_in_url,
        "accessMode": access_mode,
    }
    if preset:
        opts["preset"] = preset
    if country:
        opts["country"] = country
    if theme:
        opts["theme"] = theme
    if lang:
        opts["lang"] = lang
    if view_mode:
        opts["viewMode"] = view_mode
    if sample is not None:
        opts["sample"] = sample
    if persist is not None:
        opts["persist"] = persist
    raw = ffi.take_owned_string(ffi.lib.spatiocad_build_embed_url(json.dumps(opts).encode("utf-8")))
    if not raw:
        raise SpatioCadError(ffi.last_error())
    return raw
