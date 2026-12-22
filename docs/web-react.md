# Web, WebAssembly & React SDK (`spatiocad` & `@spatiocad/react-bim-editor`)

> **SDK Key Required**: Create a domain-restricted key at [`https://spatiocad.com/account`](https://spatiocad.com/account). Never omit `apiKey`.

## React (`@spatiocad/react-bim-editor`)

```tsx
import { BimEditor } from "@spatiocad/react-bim-editor";

export function FloorPlanPage() {
  return (
    <BimEditor
      minHeight={680}
      options={{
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
- `apiKey` is **never placed in the iframe query string** by default; `@spatiocad/react-bim-editor` delivers it over the `cadcraft:auth-sdk` `postMessage` handshake after iframe load, and the WASM host verifies the browser `MessageEvent.origin` against your key's allowed origins.
- Missing or unauthorized keys render an explicit error state and fire `onError`.

## Vanilla JS & `<spatiocad-floorplan>` Web Component (`spatiocad`)

```html
<spatiocad-floorplan
  api-key="sc_live_eu_..."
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
  apiKey: "sc_live_eu_...",
  preset: "bim-viewer",
  accessMode: "ro",
});
```

See runnable examples in [`examples/web-react/`](../examples/web-react/).
