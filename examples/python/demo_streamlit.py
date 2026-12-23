import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages" / "python"))

import streamlit as st
from spatiocad import BimEditor

st.set_page_config(page_title="SpatioCAD BIM Editor Demo", layout="wide")
st.title("SpatioCAD Floor Plan & 3D BIM Editor")

# Optional: omit SPATIOCAD_API_KEY for keyless Demo Version mode, or set it to remove watermarks.
api_key = os.environ.get("SPATIOCAD_API_KEY", "").strip() or None
if not api_key:
    st.info("Running in keyless Demo Version mode. Set SPATIOCAD_API_KEY from https://spatiocad.com/account to remove watermarks.")

editor = BimEditor(
    api_key=api_key,
    preset="floor-plan-editor",
    access_mode="rw",
    country="PL",
    theme="dark",
    height=720,
)
editor.to_streamlit()
