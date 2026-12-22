import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");
const webPkgDir = path.join(rootDir, "packages/web");
const reactPkgDir = path.join(rootDir, "packages/react");

const webEsm = await import(pathToFileURL(path.join(webPkgDir, "dist/index.mjs")).href);
const require = createRequire(import.meta.url);
const webCjs = require(path.join(webPkgDir, "dist/index.cjs"));

function loadReactBundleWithStub() {
  const origLoad = Module._load;
  const effects = [];
  const fakeReact = {
    forwardRef: (fn) => ({ __render: fn }),
    useState: (init) => [typeof init === "function" ? init() : init, () => {}],
    useRef: (init) => ({ current: init }),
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
  Module._load = function (request, parent, isMain) {
    if (request === "react") return fakeReact;
    if (request === "react/jsx-runtime") return fakeJsx;
    return origLoad.apply(this, arguments);
  };
  try {
    const mod = require(path.join(reactPkgDir, "dist-lib/index.cjs"));
    return { mod, effects };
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

  return { fakeWindow, fakeDocument, FakeElement, FakeHTMLElement, FakeCustomEvent, postedToIframe };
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

test("packages/web rejects missing apiKey and sends cadcraft:auth-sdk handshake", () => {
  for (const mod of [webEsm, webCjs]) {
    const dom = createFakeDom("https://localhost:5173");
    withDom(dom, () => {
      const missingContainer = new dom.FakeElement("div");
      let capturedErr = null;
      assert.throws(
        () => mod.mount(missingContainer, { preset: "floor-plan", onError: (e) => { capturedErr = e; } }),
        /apiKey is required/i
      );
      assert.ok(capturedErr instanceof Error);
      assert.equal(missingContainer.children[0].getAttribute("data-testid"), "spatiocad-sdk-error");

      const okContainer = new dom.FakeElement("div");
      const inst = mod.mount(okContainer, {
        apiKey: "sc_live_eu_fxqd0iwhL1WWGbn4B02iOkv9ugON8fiuhKLQi6IUzgA",
        preset: "floor-plan",
      });
      assert.ok(!inst.iframe.src.includes("sc_live_eu_fxqd0iwhL1WWGbn4B02iOkv9ugON8fiuhKLQi6IUzgA"));
      dom.fakeWindow.dispatchMessage({
        source: inst.iframe.contentWindow,
        origin: "https://spatiocad.com",
        data: { type: "cadcraft:auth-required" },
      });
      assert.equal(dom.postedToIframe.length, 1);
      assert.deepEqual(dom.postedToIframe[0], {
        msg: {
          type: "cadcraft:auth-sdk",
          apiKey: "sc_live_eu_fxqd0iwhL1WWGbn4B02iOkv9ugON8fiuhKLQi6IUzgA",
          origin: "https://localhost:5173",
        },
        targetOrigin: "https://spatiocad.com",
      });
      inst.destroy();
    });
  }
});

test("packages/react BimEditor enforces apiKey, omits iframe when missing, and omits key from iframe URL", () => {
  const { mod, effects } = loadReactBundleWithStub();
  assert.ok(mod.BimEditor);
  assert.equal(mod.resolveApiKey(undefined, {}), undefined);
  assert.equal(mod.resolveApiKey(undefined, { apiKey: "  " }), undefined);
  assert.equal(mod.resolveApiKey(undefined, { apiKey: "  sc_live_eu_demo  " }), "sc_live_eu_demo");
  assert.match(mod.MISSING_API_KEY_ERROR, /spatiocad\.com\/account/i);

  // Check ESM bundle file exists & exports BimEditor
  const esmSource = fs.readFileSync(path.join(reactPkgDir, "dist-lib/index.js"), "utf8");
  assert.match(esmSource, /cadcraft:auth-sdk/);
  assert.match(esmSource, /spatiocad\.com\/account/);

  // Missing apiKey renders error alert and omits iframe
  effects.length = 0;
  let capturedErr = null;
  const missingVdom = mod.BimEditor.__render(
    { options: { preset: "floor-plan" }, onError: (e) => { capturedErr = e; } },
    null
  );
  const missingChildren = missingVdom.props.children.filter(Boolean);
  assert.equal(missingChildren.some((c) => c.type === "iframe"), false);
  assert.equal(missingChildren[0].props["data-testid"], "spatiocad-sdk-error");
  effects[0]();
  assert.ok(capturedErr instanceof Error);
  assert.match(capturedErr.message, /apiKey is required/i);

  // Valid apiKey renders iframe without key in src URL
  effects.length = 0;
  const demoKey = "sc_live_eu_fxqd0iwhL1WWGbn4B02iOkv9ugON8fiuhKLQi6IUzgA";
  const okVdom = mod.BimEditor.__render({ options: { apiKey: demoKey, preset: "floor-plan-editor" } }, null);
  const okChildren = okVdom.props.children.filter(Boolean);
  const iframeNode = okChildren.find((c) => c.type === "iframe");
  assert.ok(iframeNode);
  assert.ok(!iframeNode.props.src.includes(demoKey));
});
