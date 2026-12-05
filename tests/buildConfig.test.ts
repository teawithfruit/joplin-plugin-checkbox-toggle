import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import createCheckboxRenderer from "../src/checkboxRenderer.ts";

// Wiring between the sources, the build config and the plugin entry: a
// mismatch here builds without errors but breaks the plugin in Joplin.
const root = (path: string) =>
  fileURLToPath(new URL("../" + path, import.meta.url));
const read = (path: string) => readFileSync(root(path), "utf8");

const extraScripts: string[] = JSON.parse(
  read("plugin.config.json"),
).extraScripts;
const manifest = JSON.parse(read("src/manifest.json"));
const built = (script: string) => "./" + script.replace(/\.ts$/, ".js");

test("every extra script in plugin.config.json exists in src", () => {
  for (const script of extraScripts) {
    assert.ok(existsSync(root("src/" + script)), `src/${script} is missing`);
  }
});

test("the plugin registers exactly the built content scripts", () => {
  const index = read("src/index.ts");
  const registered = Array.from(
    index.matchAll(/"(\.\/[\w]+\.js)"/g),
    (m) => m[1],
  );
  assert.deepEqual(
    registered.sort(),
    extraScripts
      .filter((script) => script !== "checkboxRendererBrowser.ts")
      .map(built)
      .sort(),
  );
});

test("the webview script is built as a plain browser script and loaded as an asset", () => {
  assert.ok(extraScripts.includes("checkboxRendererBrowser.ts"));
  assert.match(
    read("webpack.config.cjs"),
    /const browserScripts = \['checkboxRendererBrowser\.ts'\];/,
  );
  const assets = createCheckboxRenderer({ contentScriptId: "test" })
    .assets({})
    .map((asset) => asset.name);
  assert.ok(assets.includes("checkboxRendererBrowser.js"));
});

test("the webview script posts to the renderer's content script ID", () => {
  const id = read("src/index.ts").match(/MARKDOWN_SCRIPT_ID = "(\w+)"/)![1];
  assert.match(read("src/checkboxRendererBrowser.ts"), new RegExp(`"${id}"`));
});

test("package.json and manifest.json agree on the version", () => {
  assert.equal(
    JSON.parse(read("package.json")).version,
    JSON.parse(read("src/manifest.json")).version,
  );
});

// The manifest is not validated by the build, so a typo here silently turns
// the plugin desktop-only.
test("the manifest publishes the plugin for desktop and mobile", () => {
  assert.deepEqual([...manifest.platforms].sort(), ["desktop", "mobile"]);
});

test("platforms only lists platforms Joplin knows, without repeats", () => {
  assert.ok(Array.isArray(manifest.platforms));
  for (const platform of manifest.platforms) {
    assert.ok(["desktop", "mobile"].includes(platform), platform);
  }
  assert.equal(new Set(manifest.platforms).size, manifest.platforms.length);
});

// Without app_min_version_mobile the mobile app uses app_min_version; plugins
// were only supported on mobile from Joplin 3.0.
test("the mobile minimum is a version that supports plugins", () => {
  const mobileMin = manifest.app_min_version_mobile ?? manifest.app_min_version;
  assert.ok(Number(String(mobileMin).split(".")[0]) >= 3, mobileMin);
  if (manifest.app_min_version_mobile) {
    assert.ok(manifest.platforms.includes("mobile"));
  }
});
