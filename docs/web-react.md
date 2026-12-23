# Web, WebAssembly & React SDK (`spatiocad` & `@spatiocad/react-bim-editor`)

> **Keyless Demo Mode & Optional SDK Key**: Both `<BimEditor />` and `<spatiocad-floorplan>` / `mount()` work out of the box **without** an `apiKey` in keyless **Demo Version** mode (full CAD/BIM features with a bottom-right `"Demo Version"` watermark and watermarked prints/visual exports). Create an optional domain-restricted key (`sc_live_...`) at [`https://spatiocad.com/account`](https://spatiocad.com/account) to remove watermarks.

## React (`@spatiocad/react-bim-editor`)

```tsx
import { BimEditor } from "@spatiocad/react-bim-editor";

export function FloorPlanPage() {
  return (
    <BimEditor
      minHeight={680}
      options={{
        // Optional: omit apiKey for keyless Demo Version mode
        apiKey: import.meta.env.VITE_SPATIOCAD_API_KEY,
        preset: "floor-plan-editor",
        accessMode: "rw",
        country: "PL",
        theme: "dark",
        sample: true,
      }}
      onReady={(editor) => console.log("Ready", editor)}
      onError={(err) => console.error("Auth/Boot failed:", err.message)}
    />
  );
}
```

### Security Notes
- When provided, `apiKey` is **never placed in the iframe query string** by default; `@spatiocad/react-bim-editor` delivers it over the `cadcraft:auth-sdk` `postMessage` handshake after iframe load, and the WASM host verifies the browser `MessageEvent.origin` against your key's allowed origins.
- Omitting `apiKey` enters keyless Demo Version mode and logs an informational console message (`console.info`). Explicitly passing an invalid or unauthorized `apiKey` still renders an explicit error state and fires `onError`.

## Vanilla JS & `<spatiocad-floorplan>` Web Component (`spatiocad`)

```html
<!-- Omit api-key for keyless Demo Version mode, or pass api-key="sc_live_eu_..." -->
<spatiocad-floorplan
  preset="floor-plan"
  access-mode="ro"
  country="PL"
  sample="true"
></spatiocad-floorplan>

<script type="module">
  import { registerWebComponents } from "spatiocad";
  registerWebComponents();
</script>
```

Or imperative mount:

```ts
import { mount } from "spatiocad";

const viewer = mount("#container", {
  // Optional apiKey: omit for Demo Version mode, or pass "sc_live_eu_..."
  preset: "bim-viewer",
  accessMode: "ro",
});
```

See runnable examples in [`examples/web-react/`](../examples/web-react/).
