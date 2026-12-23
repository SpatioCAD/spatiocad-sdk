from __future__ import annotations

import json
from typing import Any, Optional, Sequence, Union
from urllib.parse import urlencode, urlsplit

from .document import SpatioCadError, _log_demo_notice_once, _resolve_api_key


class BimEditor:
    """
    Interactive SpatioCAD BIM & 2D/3D CAD editor widget for Jupyter, Streamlit, and pywebview.
    Matches the React <BimEditor /> API, runs in keyless Demo Version mode when api_key is omitted,
    and sends optional api_key securely via postMessage handshake.
    """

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
    ) -> None:
        resolved_key = _resolve_api_key(api_key)
        self.api_key: Optional[str] = resolved_key or None
        if not self.api_key:
            _log_demo_notice_once()
        self.base_url = base_url.strip() or "https://spatiocad.com/embed/"
        self.preset = preset
        self.access_mode = access_mode
        self.country = country
        self.theme = theme
        self.lang = lang
        self.view_mode = view_mode
        self.features = features
        self.sample = sample
        self.height = height

    def embed_url(self) -> str:
        params: dict[str, str] = {
            "host": "parent",
            "preset": self.preset,
            "accessMode": self.access_mode,
            "theme": self.theme,
            "lang": self.lang,
            "sample": "1" if self.sample else "0",
            "persist": "0",
        }
        if self.country:
            params["country"] = self.country
        if self.view_mode:
            params["viewMode"] = self.view_mode
        if self.features:
            params["features"] = (
                ",".join(self.features) if not isinstance(self.features, str) else self.features
            )
        sep = "&" if "?" in self.base_url else "?"
        return f"{self.base_url}{sep}{urlencode(params)}"

    def render_html(self, *, element_id: str = "spatiocad-bim-editor") -> str:
        src = self.embed_url()
        auth_dict: dict[str, Any] = {"type": "cadcraft:auth-sdk", "apiKey": self.api_key or ""}
        if not self.api_key:
            auth_dict["mode"] = "demo"
        auth_payload = json.dumps(auth_dict)
        src_json = json.dumps(src)
        parsed = urlsplit(src)
        target_origin = json.dumps(
            f"{parsed.scheme}://{parsed.netloc}" if parsed.scheme and parsed.netloc else "*"
        )
        return f"""
<div id="{element_id}-wrap" style="width:100%;height:{int(self.height)}px;border-radius:12px;overflow:hidden;border:1px solid #262b36;background:#0e1116;position:relative;">
  <iframe
    id="{element_id}"
    src={src_json}
    style="width:100%;height:100%;border:0;display:block;"
    allow="clipboard-read; clipboard-write"
    sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups"
  ></iframe>
  <script>
    (function() {{
      var wrap = document.getElementById({json.dumps(element_id + "-wrap")});
      var frame = document.getElementById({json.dumps(element_id)});
      if (!frame) return;
      var payload = {auth_payload};
      var targetOrigin = {target_origin};
      function sendAuth() {{
        try {{
          var msg = Object.assign({{}}, payload);
          if (window.location && window.location.origin && window.location.origin !== 'null') {{
            msg.origin = window.location.origin;
          }}
          if (frame.contentWindow) frame.contentWindow.postMessage(msg, targetOrigin);
        }} catch (e) {{}}
      }}
      frame.addEventListener('load', sendAuth);
      window.addEventListener('message', function(ev) {{
        if (ev.source !== frame.contentWindow || !ev.data) return;
        if (targetOrigin !== '*' && ev.origin !== targetOrigin) return;
        var t = ev.data.type;
        if (t === 'cadcraft:auth-required' || t === 'cadcraft:ready-for-auth') {{
          sendAuth();
        }} else if (t === 'cadcraft:failed' && wrap) {{
          var errMsg = ev.data.error || ev.data.message || 'SpatioCAD license activation failed';
          var alertEl = document.createElement('div');
          alertEl.setAttribute('role', 'alert');
          alertEl.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#090b10;color:#fca5a5;padding:24px;font-family:system-ui,sans-serif;text-align:center;';
          alertEl.textContent = errMsg;
          wrap.appendChild(alertEl);
        }}
      }});
    }})();
  </script>
</div>
""".strip()

    def _repr_html_(self) -> str:
        """Jupyter Notebook / IPython rich HTML display hook."""
        return self.render_html()

    def to_streamlit(self) -> Any:
        """Render inside a Streamlit application via streamlit.components.v1.html."""
        import streamlit.components.v1 as components  # type: ignore

        return components.html(self.render_html(), height=int(self.height) + 12, scrolling=False)

    def open_window(self, title: str = "SpatioCAD BIM Editor", width: int = 1280, height: int = 800) -> None:
        """Open a native desktop window via pywebview."""
        import webview  # type: ignore

        webview.create_window(title, html=self.render_html(), width=width, height=height)
        webview.start()
