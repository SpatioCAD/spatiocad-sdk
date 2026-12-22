import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages" / "python"))

import spatiocad


def main() -> None:
    api_key = os.environ.get("SPATIOCAD_API_KEY", "").strip()
    if not api_key:
        raise SystemExit("Set SPATIOCAD_API_KEY (obtain an SDK key at https://spatiocad.com/account)")

    status = spatiocad.init(api_key=api_key, bundle_id="com.spatiocad.example.python")
    print("License status:", status)

    with spatiocad.new_drawing(metric=True) as doc:
        doc.exec("line", {"points": [[0, 0], [4000, 0]]})
        print("Inspect:", doc.inspect())
        svg = doc.export("svg")
        print("Exported SVG bytes:", len(svg))

    editor = spatiocad.BimEditor(api_key=api_key, preset="floor-plan", country="PL")
    print("Embed URL:", editor.embed_url())


if __name__ == "__main__":
    main()
