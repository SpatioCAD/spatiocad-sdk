import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages" / "python"))

import streamlit as st
from spatiocad import BimEditor

st.set_page_config(page_title="SpatioCAD BIM Editor Demo", layout="wide")
st.title("SpatioCAD Floor Plan & 3D BIM Editor")

api_key = os.environ.get("SPATIOCAD_API_KEY", "").strip()
if not api_key:
    st.error("SPATIOCAD_API_KEY is required. Obtain an SDK key at https://spatiocad.com/account.")
else:
    editor = BimEditor(
        api_key=api_key,
        preset="floor-plan-editor",
        access_mode="rw",
        country="PL",
        theme="dark",
        height=720,
    )
    editor.to_streamlit()
