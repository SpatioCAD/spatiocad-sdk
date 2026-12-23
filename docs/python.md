# Python SDK (`spatiocad`)

> **Keyless Demo Mode & Optional SDK Key**: `spatiocad.init()`, `new_drawing()`, and `BimEditor()` work immediately **without** an `api_key` in keyless **Demo Version** mode (logs informational guidance via the `spatiocad` logger / `stderr`, and watermarks visual exports). Pass `api_key="sc_live_..."` or set `SPATIOCAD_API_KEY` from [`https://spatiocad.com/account`](https://spatiocad.com/account) to remove watermarks. Explicit invalid or expired keys still raise `SpatioCadError`.

## Native CAD/BIM Processing (`ctypes` over `spatiocad_ffi`)

```python
import os
import spatiocad

# Omit api_key for keyless Demo Version mode, or pass SPATIOCAD_API_KEY
spatiocad.init(
    api_key=os.environ.get("SPATIOCAD_API_KEY"),
    bundle_id="com.example.python-cad",
)

with spatiocad.new_drawing(metric=True) as doc:
    doc.exec("line", {"points": [[0, 0], [4000, 0]]})
    print(doc.inspect())
    svg_bytes = doc.export("svg")
```

## Interactive `<BimEditor />` Widget (Jupyter, Streamlit, pywebview)

```python
from spatiocad import BimEditor

editor = BimEditor(
    api_key=os.environ.get("SPATIOCAD_API_KEY"),
    preset="floor-plan-editor",
    access_mode="rw",
    country="PL",
)

# Jupyter Notebook: simply evaluate `editor` (_repr_html_)
# Streamlit: editor.to_streamlit()
# Desktop window: editor.open_window()
```

## Binary-Only Wheel Packaging
`packages/python/pyproject.toml` builds platform wheels (`bdist_wheel`) bundling only the stripped `spatiocad_ffi` binary and MIT Python wrapper + `.pyi` type stubs (zero Rust source). See [`examples/python/`](../examples/python/).
