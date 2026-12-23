import { useRef } from "react";
import { BimEditor, type EditorRef } from "@spatiocad/react-bim-editor";

// Optional SDK key from https://spatiocad.com/account to remove the Demo Version watermark.
// When omitted, SpatioCAD runs in keyless Demo Version mode across all domains.
const DEMO_API_KEY =
  (typeof import.meta !== "undefined" &&
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_SPATIOCAD_API_KEY) ||
  undefined;

export function App() {
  const editorRef = useRef<EditorRef>(null);

  return (
    <main style={{ height: "100vh", display: "flex", flexDirection: "column", background: "#0b0e14", color: "#fff" }}>
      <header style={{ padding: "12px 16px", display: "flex", gap: 12, alignItems: "center" }}>
        <strong>SpatioCAD React BIM Editor Demo</strong>
        <button onClick={() => editorRef.current?.editor?.setViewMode("3d")}>3D View</button>
        <button onClick={() => editorRef.current?.editor?.exportDesign("dxf")}>Export DXF</button>
      </header>
      <div style={{ flex: 1 }}>
        <BimEditor
          ref={editorRef}
          options={{
            ...(DEMO_API_KEY ? { apiKey: DEMO_API_KEY } : {}),
            preset: "floor-plan-editor",
            accessMode: "rw",
            country: "PL",
            theme: "dark",
            sample: true,
          }}
          onError={(err) => console.error("SpatioCAD init error:", err.message)}
        />
      </div>
    </main>
  );
}
