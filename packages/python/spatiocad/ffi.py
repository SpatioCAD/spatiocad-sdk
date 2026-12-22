from __future__ import annotations

import ctypes
import os
import platform
from pathlib import Path
from typing import Optional

_REPO_ROOT = Path(__file__).resolve().parents[3]
_PKG_DIR = Path(__file__).resolve().parent


def resolve_native_library_path(custom_path: Optional[str] = None) -> Path:
    if custom_path:
        p = Path(custom_path).expanduser().resolve()
        if p.exists():
            return p
    env_path = os.environ.get("SPATIOCAD_FFI_PATH")
    if env_path:
        p = Path(env_path).expanduser().resolve()
        if p.exists():
            return p

    sys_name = platform.system().lower()
    candidates: list[Path] = []
    if sys_name == "windows":
        candidates.extend([
            _PKG_DIR / "native" / "spatiocad_ffi.dll",
            _REPO_ROOT / "native" / "win-x64" / "spatiocad_ffi.dll",
        ])
    elif sys_name == "darwin":
        candidates.extend([
            _PKG_DIR / "native" / "libspatiocad_ffi.dylib",
            _REPO_ROOT / "native" / "macos-universal" / "libspatiocad_ffi.dylib",
        ])
    else:
        candidates.extend([
            _PKG_DIR / "native" / "libspatiocad_ffi.so",
            _REPO_ROOT / "native" / "linux-x64" / "libspatiocad_ffi.so",
        ])

    for candidate in candidates:
        if candidate.exists():
            return candidate

    checked = ", ".join(str(c) for c in candidates)
    raise FileNotFoundError(
        f"SpatioCAD native binary not found. Checked: {checked}. "
        "Download platform binaries from https://spatiocad.com/account?tab=downloads"
    )


class SpatioCadFfi:
    def __init__(self, library_path: Optional[str] = None) -> None:
        self.library_path = resolve_native_library_path(library_path)
        self.lib = ctypes.CDLL(str(self.library_path))
        self._configure_signatures()

    def _configure_signatures(self) -> None:
        c_char_p = ctypes.c_char_p
        c_void_p = ctypes.c_void_p
        c_int32 = ctypes.c_int32
        c_size_t = ctypes.c_size_t
        c_uint8_p = ctypes.POINTER(ctypes.c_uint8)

        self.lib.spatiocad_version.argtypes = []
        self.lib.spatiocad_version.restype = c_char_p

        self.lib.spatiocad_init.argtypes = [c_char_p]
        self.lib.spatiocad_init.restype = c_int32

        self.lib.spatiocad_last_error.argtypes = []
        self.lib.spatiocad_last_error.restype = c_void_p

        self.lib.spatiocad_license_status_json.argtypes = []
        self.lib.spatiocad_license_status_json.restype = c_void_p

        self.lib.spatiocad_doc_open_bytes.argtypes = [c_char_p, c_uint8_p, c_size_t]
        self.lib.spatiocad_doc_open_bytes.restype = c_void_p

        self.lib.spatiocad_doc_new.argtypes = [c_int32]
        self.lib.spatiocad_doc_new.restype = c_void_p

        self.lib.spatiocad_doc_inspect_json.argtypes = [c_void_p]
        self.lib.spatiocad_doc_inspect_json.restype = c_void_p

        self.lib.spatiocad_doc_exec_json.argtypes = [c_void_p, c_char_p, c_char_p]
        self.lib.spatiocad_doc_exec_json.restype = c_void_p

        self.lib.spatiocad_doc_export.argtypes = [
            c_void_p,
            c_char_p,
            ctypes.POINTER(c_uint8_p),
            ctypes.POINTER(c_size_t),
        ]
        self.lib.spatiocad_doc_export.restype = c_int32

        self.lib.spatiocad_build_embed_url.argtypes = [c_char_p]
        self.lib.spatiocad_build_embed_url.restype = c_void_p

        self.lib.spatiocad_doc_close.argtypes = [c_void_p]
        self.lib.spatiocad_doc_close.restype = None

        self.lib.spatiocad_free_string.argtypes = [c_void_p]
        self.lib.spatiocad_free_string.restype = None

        self.lib.spatiocad_free_bytes.argtypes = [c_uint8_p, c_size_t]
        self.lib.spatiocad_free_bytes.restype = None

    def take_owned_string(self, ptr: Optional[int]) -> Optional[str]:
        if not ptr:
            return None
        try:
            raw = ctypes.cast(ptr, ctypes.c_char_p).value
            return raw.decode("utf-8") if raw is not None else ""
        finally:
            self.lib.spatiocad_free_string(ptr)

    def last_error(self) -> str:
        msg = self.take_owned_string(self.lib.spatiocad_last_error())
        return msg or "Unknown SpatioCAD FFI error"
