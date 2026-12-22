# SpatioCAD Python SDK (`spatiocad`)

Official MIT-licensed Python wrapper for SpatioCAD:
- **Native FFI Engine (`SpatioCadDocument` / `open_drawing` / `new_drawing`)**: `ctypes` bindings over the stripped proprietary `spatiocad_ffi` shared library (`DXF`/`DWG`/`SVG` open, inspect, command execution, export to `dxf`/`dwg`/`svg`/`png`/`pdf`).
- **Interactive `<BimEditor />` Widget (`BimEditor`)**: Embeddable 2D/3D BIM editor for **Jupyter Notebook**, **Streamlit**, and **pywebview** desktop windows.

> **SDK Key Required**: Obtain an SDK Key (`sc_live_...`) at [`https://spatiocad.com/account`](https://spatiocad.com/account). Initialization fails deterministically without a valid `api_key`.

## Binary-Only Wheel Distribution
Release wheels bundle the precompiled `spatiocad_ffi` binary for each platform (`win_amd64`, `manylinux_2_28_x86_64`, `macosx_universal2`) with zero Rust source files. To build a local wheel after staging the native binary into `spatiocad/native/`:
```bash
python -m build --wheel
```
