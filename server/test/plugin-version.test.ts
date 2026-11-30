import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { verifiedIvaPath } from "../src/iva-installation.ts";
import { PluginVersionCheck } from "../src/plugin-version.ts";

const PIN = "1".repeat(40);

async function world(t: TestContext, entry: object) {
  const home = await mkdtemp(join(tmpdir(), "iva-bitrix24-version-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const data = join(home, "data");
  const root = join(data, "custom", "plugins", "bitrix24");
  await mkdir(root, { recursive: true });
  await writeFile(join(root, "plugin.json"), JSON.stringify({ version: "1.1.0-rc.2" }));
  await writeFile(join(data, "custom", "plugins.json"), JSON.stringify({
    plugins: [{ name: "bitrix24", sha: PIN, ...entry }],
  }));
  return { data, root };
}

test("reports the catalog pin from recorded state", async t => {
  const { root } = await world(t, { ref: PIN, marketplace: "iva-plugins" });
  const result = await new PluginVersionCheck({ PLUGIN_ROOT: root }).check();
  assert.equal(result.state, "pinned");
  assert.equal(result.ref, PIN);
  assert.equal(result.currentSha, PIN);
  assert.equal(result.currentVersion, "1.1.0-rc.2");
  assert.match(result.message, /каталогом/u);
});

test("direct Git and earlier local installations report a manual update path", async t => {
  const { root } = await world(t, { source: "mamysh/iva-bitrix24/plugin@stable", ref: "stable" });
  const result = await new PluginVersionCheck({ PLUGIN_ROOT: root }).check();
  assert.equal(result.state, "manual");
  assert.match(result.message, /в терминале/u);
});

test("verifies Iva installation path against its CLI wrapper and data directory", async (t) => {
  const paths = await world(t, {});
  const ivaRoot = join(paths.data, "..");
  const wrapper = join(ivaRoot, "iva-cli");
  await mkdir(join(ivaRoot, "current"));
  await writeFile(wrapper, `IVA_ROOT="${ivaRoot}"\nIVA_DATA="${paths.data}"\n`);
  assert.equal(await verifiedIvaPath(paths.data, wrapper), await realpath(ivaRoot));
  assert.equal(await verifiedIvaPath(join(ivaRoot, "other-data"), wrapper), null);
  await writeFile(wrapper, `IVA_ROOT="${ivaRoot}"\nIVA_DATA="${join(ivaRoot, "other-data")}"\n`);
  assert.equal(await verifiedIvaPath(paths.data, wrapper), null);
});
