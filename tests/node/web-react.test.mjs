import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");
const webPkgDir = path.join(rootDir, "packages/web");
const reactPkgDir = path.join(rootDir, "packages/react");
const reactBimMirrorDir = path.join(os.homedir(), "teamwork_projects", "spatiocad_react_bim");

const webEsm = await import(pathToFileURL(path.join(webPkgDir, "dist/index.mjs")).href);
const require = createRequire(import.meta.url);
const webCjs = require(path.join(webPkgDir, "dist/index.cjs"));

function loadReactBundleWithStub(bundleCjsPath) {
  const origLoad = Module._load;
  const resolvedPath = require.resolve(bundleCjsPath);
  delete require.cache[resolvedPath];

  let effects = [];
  const stateSlots = [];
  const refSlots = [];
  let stateCursor = 0;
  let refCursor = 0;

  const fakeReact = {
    forwardRef: (fn) => ({
      __render: (props, ref) => {
        stateCursor = 0;
        refCursor = 0;
        effects = [];
        return fn(props, ref);
      },
      getEffects: () => effects,
    }),
    useState: (init) => {
      const idx = stateCursor++;
      if (!(idx in stateSlots)) {
        stateSlots[idx] = typeof init === "function" ? init() : init;
      }
      const setState = (val) => {
        stateSlots[idx] = typeof val === "function" ? val(stateSlots[idx]) : val;
      };
      return [stateSlots[idx], setState];
    },
    useRef: (init) => {
      const idx = refCursor++;
      if (!(idx in refSlots)) {
        refSlots[idx] = { current: init };
      }
      return refSlots[idx];
    },
    useMemo: (fn) => fn(),
    useImperativeHandle: () => {},
    useEffect: (fn) => {
      effects.push(fn);
    },
  };
  const fakeJsx = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
    Fragment: Symbol("Fragment"),
  };
  Module._load = function (request) {
    if (request === "react") return fakeReact;
    if (request === "react/jsx-runtime") return fakeJsx;
    return origLoad.apply(this, arguments);
  };
  try {
    const mod = require(resolvedPath);
    return { mod };
  } finally {
    Module._load = origLoad;
  }
}

function createFakeDom(pageOrigin = "https://localhost:5173") {
  const listeners = new Map();
  const postedToIframe = [];
  const registered = new Map();

  class FakeElement {
    constructor(tagName = "div") {
      this.tagName = tagName.toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.style = {};
      this._innerHTML = "";
      this.textContent = "";
      this.isConnected = true;
      this.contentWindow = null;
      this._listeners = new Map();
    }
    set innerHTML(val) {
      this._innerHTML = String(val);
      if (val === "") this.children = [];
    }
    get innerHTML() {
      return this._innerHTML;
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
    }
    getAttribute(k) {
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    hasAttribute(k) {
      return this.attributes.has(k);
    }
    appendChild(child) {
      this.children.push(child);
      return child;
    }
    remove() {
      this.isConnected = false;
    }
    addEventListener(type, fn) {
      const list = this._listeners.get(type) ?? [];
      list.push(fn);
      this._listeners.set(type, list);
    }
    removeEventListener(type, fn) {
      const list = this._listeners.get(type) ?? [];
      this._listeners.set(type, list.filter((f) => f !== fn));
    }
    dispatchEvent(ev) {
      const list = this._listeners.get(ev.type) ?? [];
      for (const fn of list) fn(ev);
      return true;
    }
  }

  class FakeHTMLElement extends FakeElement {}

  const fakeWindow = {
    location: { origin: pageOrigin, href: `${pageOrigin}/demo` },
    customElements: {
      get: (name) => registered.get(name),
      define: (name, cls) => registered.set(name, cls),
    },
    addEventListener: (type, fn) => {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    removeEventListener: (type, fn) => {
      const list = listeners.get(type) ?? [];
      listeners.set(type, list.filter((f) => f !== fn));
    },
    dispatchMessage: (ev) => {
      for (const fn of listeners.get("message") ?? []) fn(ev);
    },
  };

  const fakeDocument = {
    createElement(tag) {
      const el = new FakeElement(tag);
      if (tag.toLowerCase() === "iframe") {
        el.contentWindow = {
          postMessage(msg, targetOrigin) {
            postedToIframe.push({ msg, targetOrigin });
          },
        };
      }
      return el;
    },
    querySelector: () => null,
  };

  class FakeCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.detail = init.detail;
    }
  }

  return {
    fakeWindow,
    fakeDocument,
    FakeElement,
    FakeHTMLElement,
    FakeCustomEvent,
    postedToIframe,
    registered,
  };
}

function withDom(dom, fn) {
  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
    CustomEvent: globalThis.CustomEvent,
  };
  globalThis.window = dom.fakeWindow;
  globalThis.document = dom.fakeDocument;
  globalThis.HTMLElement = dom.FakeHTMLElement;
  globalThis.CustomEvent = dom.FakeCustomEvent;
  try {
    return fn();
  } finally {
    globalThis.window = prev.window;
    globalThis.document = prev.document;
    globalThis.HTMLElement = prev.HTMLElement;
    globalThis.CustomEvent = prev.CustomEvent;
  }
}

function captureConsoleInfo(fn) {
  const orig = console.info;
  const infoMsgs = [];
  console.info = (...args) => {
    infoMsgs.push(args.map((a) => String(a)).join(" "));
  };
  try {
    const res = fn();
    return { res, infoMsgs };
  } finally {
    console.info = orig;
  }
}

test("packages/web supports keyless mount(), <spatiocad-floorplan>, R3 console.info, demo handshake, and explicit cadcraft:failed", async () => {
  const modules = [
    { name: "packages/web/dist/index.mjs", mod: webEsm, hasWebComponents: true },
    { name: "packages/web/dist/index.cjs", mod: webCjs, hasWebComponents: false },
  ];
  const mirrorWebPath = path.join(reactBimMirrorDir, "packages/spatiocad/dist/index.mjs");
  if (fs.existsSync(mirrorWebPath)) {
    const mirrorMod = await import(pathToFileURL(mirrorWebPath).href);
    modules.push({
      name: "spatiocad_react_bim/packages/spatiocad/dist/index.mjs",
      mod: mirrorMod,
      hasWebComponents: true,
    });
  }

  for (const { name, mod, hasWebComponents } of modules) {
    const dom = createFakeDom("https://localhost:5173");
    withDom(dom, () => {
      // 1. Keyless mount() succeeds, logs R3 console.info, and sends demo handshake
      const demoContainer = new dom.FakeElement("div");
      const { res: instDemo, infoMsgs } = captureConsoleInfo(() =>
        mod.mount(demoContainer, { preset: "floor-plan" })
      );
      assert.ok(instDemo.iframe, `${name}: expected iframe`);
      assert.ok(!instDemo.iframe.src.includes("apiKey="), `${name}: keyless src must omit apiKey`);
      assert.equal(infoMsgs.length, 1, `${name}: expected single R3 console.info`);
      assert.match(infoMsgs[0], /Demo Version/);
      assert.match(infoMsgs[0], /https:\/\/spatiocad\.com\/account/);

      instDemo.iframe.dispatchEvent({ type: "load" });
      dom.fakeWindow.dispatchMessage({
        source: instDemo.iframe.contentWindow,
        origin: "https://spatiocad.com",
        data: { type: "cadcraft:auth-required" },
      });
      assert.equal(dom.postedToIframe.length, 2);
      for (const entry of dom.postedToIframe) {
        assert.deepEqual(entry, {
          msg: {
            type: "cadcraft:auth-sdk",
            apiKey: "",
            mode: "demo",
            origin: "https://localhost:5173",
          },
          targetOrigin: "https://spatiocad.com",
        });
      }
      instDemo.destroy();

      // 2. <spatiocad-floorplan> custom element mounts keyless with zero attributes (ESM builds)
      if (hasWebComponents) {
        dom.postedToIframe.length = 0;
        mod.registerWebComponents();
        const FloorplanEl = dom.registered.get("spatiocad-floorplan");
        assert.ok(FloorplanEl, `${name}: <spatiocad-floorplan> not registered`);
        const el = new FloorplanEl();
        const { infoMsgs: elInfo } = captureConsoleInfo(() => el.connectedCallback());
        assert.equal(elInfo.length, 1);
        assert.match(elInfo[0], /Demo Version/);
        assert.ok(el.editor?.iframe, `${name}: <spatiocad-floorplan> must mount iframe`);
        dom.fakeWindow.dispatchMessage({
          source: el.editor.iframe.contentWindow,
          origin: "https://spatiocad.com",
          data: { type: "cadcraft:ready-for-auth" },
        });
        assert.deepEqual(dom.postedToIframe[0], {
          msg: {
            type: "cadcraft:auth-sdk",
            apiKey: "",
            mode: "demo",
            origin: "https://localhost:5173",
          },
          targetOrigin: "https://spatiocad.com",
        });
        el.disconnectedCallback();
      }

      // 3. Explicit cadcraft:failed still renders error alert and invokes onError
      dom.postedToIframe.length = 0;
      const errContainer = new dom.FakeElement("div");
      let capturedErr = null;
      const badKey = "sc_live_invalid_test";
      const { res: instKey, infoMsgs: keyInfo } = captureConsoleInfo(() =>
        mod.mount(errContainer, {
          apiKey: badKey,
          preset: "floor-plan",
          onError: (e) => {
            capturedErr = e;
          },
        })
      );
      assert.equal(keyInfo.length, 0, `${name}: licensed mount must not log demo R3 notice`);
      assert.ok(!instKey.iframe.src.includes(badKey));
      dom.fakeWindow.dispatchMessage({
        source: instKey.iframe.contentWindow,
        origin: "https://spatiocad.com",
        data: { type: "cadcraft:auth-required" },
      });
      assert.deepEqual(dom.postedToIframe[0], {
        msg: {
          type: "cadcraft:auth-sdk",
          apiKey: badKey,
          origin: "https://localhost:5173",
        },
        targetOrigin: "https://spatiocad.com",
      });

      dom.fakeWindow.dispatchMessage({
        source: instKey.iframe.contentWindow,
        origin: "https://spatiocad.com",
        data: { type: "cadcraft:failed", error: "ERR_LICENSE_INVALID: invalid SDK key" },
      });
      assert.ok(capturedErr instanceof Error);
      assert.match(capturedErr.message, /ERR_LICENSE_INVALID/);
      assert.equal(errContainer.children[0].getAttribute("data-testid"), "spatiocad-sdk-error");
      instKey.destroy();
    });
  }
});

test("packages/react and spatiocad_react_bim <BimEditor /> support keyless demo mode, R3 console.info, and cadcraft:failed handling", () => {
  const reactTargets = [
    {
      name: "packages/react/dist-lib",
      cjsPath: path.join(reactPkgDir, "dist-lib/index.cjs"),
      esmPath: path.join(reactPkgDir, "dist-lib/index.js"),
    },
  ];
  const mirrorCjs = path.join(reactBimMirrorDir, "dist-lib/index.cjs");
  const mirrorEsm = path.join(reactBimMirrorDir, "dist-lib/index.js");
  if (fs.existsSync(mirrorCjs) && fs.existsSync(mirrorEsm)) {
    reactTargets.push({
      name: "spatiocad_react_bim/dist-lib",
      cjsPath: mirrorCjs,
      esmPath: mirrorEsm,
    });
  }

  for (const target of reactTargets) {
    const esmSource = fs.readFileSync(target.esmPath, "utf8");
    assert.match(esmSource, /cadcraft:auth-sdk/, target.name);
    assert.match(esmSource, /spatiocad\.com\/account/, target.name);
    assert.match(esmSource, /Demo Version/, target.name);

    // 1. Keyless <BimEditor /> renders iframe (no blocking error), logs R3, and sends demo handshake
    {
      const { mod } = loadReactBundleWithStub(target.cjsPath);
      assert.ok(mod.BimEditor, target.name);
      assert.equal(mod.resolveApiKey(undefined, {}), undefined);
      assert.equal(mod.resolveApiKey(undefined, { apiKey: "  " }), undefined);
      assert.equal(mod.resolveApiKey(undefined, { apiKey: "  sc_live_eu_demo  " }), "sc_live_eu_demo");

      const dom = createFakeDom("https://localhost:5173");
      withDom(dom, () => {
        const cleanups = [];
        const vdom = mod.BimEditor.__render({ options: { preset: "floor-plan" } }, null);
        const children = vdom.props.children.filter(Boolean);
        const iframeNode = children.find((c) => c.type === "iframe");
        assert.ok(iframeNode, `${target.name}: keyless BimEditor must render iframe`);
        assert.equal(
          children.some((c) => c.props?.["data-testid"] === "spatiocad-sdk-error"),
          false,
          `${target.name}: keyless BimEditor must not show error overlay`
        );
        assert.ok(!iframeNode.props.src.includes("apiKey="));

        // Attach fake contentWindow to ref
        iframeNode.props.ref.current = {
          contentWindow: {
            postMessage(msg, targetOrigin) {
              dom.postedToIframe.push({ msg, targetOrigin });
            },
          },
        };

        const { infoMsgs } = captureConsoleInfo(() => {
          for (const eff of mod.BimEditor.getEffects()) {
            const c = eff();
            if (typeof c === "function") cleanups.push(c);
          }
        });
        assert.equal(infoMsgs.length, 1, `${target.name}: expected R3 console.info`);
        assert.match(infoMsgs[0], /Demo Version/);
        assert.match(infoMsgs[0], /https:\/\/spatiocad\.com\/account/);

        // Trigger onLoad + cadcraft:auth-required
        iframeNode.props.onLoad();
        dom.fakeWindow.dispatchMessage({
          source: iframeNode.props.ref.current.contentWindow,
          origin: "https://spatiocad.com",
          data: { type: "cadcraft:auth-required" },
        });
        assert.equal(dom.postedToIframe.length, 2);
        for (const entry of dom.postedToIframe) {
          assert.deepEqual(entry, {
            msg: {
              type: "cadcraft:auth-sdk",
              apiKey: "",
              mode: "demo",
              origin: "https://localhost:5173",
            },
            targetOrigin: "https://spatiocad.com",
          });
        }
        for (const cleanup of cleanups) cleanup();
      });
    }

    // 2. Explicit cadcraft:failed still surfaces sdkError overlay & calls onError
    {
      const { mod } = loadReactBundleWithStub(target.cjsPath);
      const dom = createFakeDom("https://localhost:5173");
      withDom(dom, () => {
        const cleanups = [];
        let capturedErr = null;
        const badKey = "sc_live_invalid_test";
        const vdom = mod.BimEditor.__render(
          {
            options: { apiKey: badKey, preset: "floor-plan-editor" },
            onError: (e) => {
              capturedErr = e;
            },
          },
          null
        );
        const iframeNode = vdom.props.children.filter(Boolean).find((c) => c.type === "iframe");
        assert.ok(iframeNode);
        assert.ok(!iframeNode.props.src.includes(badKey));

        iframeNode.props.ref.current = {
          contentWindow: {
            postMessage(msg, targetOrigin) {
              dom.postedToIframe.push({ msg, targetOrigin });
            },
          },
        };

        const { infoMsgs } = captureConsoleInfo(() => {
          for (const eff of mod.BimEditor.getEffects()) {
            const c = eff();
            if (typeof c === "function") cleanups.push(c);
          }
        });
        assert.equal(infoMsgs.length, 0, `${target.name}: explicit apiKey must not emit demo info`);

        dom.fakeWindow.dispatchMessage({
          source: iframeNode.props.ref.current.contentWindow,
          origin: "https://spatiocad.com",
          data: { type: "cadcraft:failed", error: "ERR_LICENSE_INVALID: key rejected" },
        });
        assert.ok(capturedErr instanceof Error);
        assert.match(capturedErr.message, /ERR_LICENSE_INVALID/);

        const rerendered = mod.BimEditor.__render(
          { options: { apiKey: badKey, preset: "floor-plan-editor" } },
          null
        );
        const errAlert = rerendered.props.children
          .filter(Boolean)
          .find((c) => c.props?.["data-testid"] === "spatiocad-sdk-error");
        assert.ok(errAlert, `${target.name}: cadcraft:failed must render sdk-error alert`);

        for (const cleanup of cleanups) cleanup();
      });
    }
  }
});
