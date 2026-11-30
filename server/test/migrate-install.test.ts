import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { migrateInstall } from "../src/migrate-install.ts";

async function fixture(t: TestContext, oldEnabled = false) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "iva-bitrix-migration-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  const plugins = join(root, "custom", "plugins");
  const oldData = join(root, "plugin-data", "bitrix24-read");
  const newData = join(root, "plugin-data", "bitrix24");
  await mkdir(plugins, { recursive: true });
  await mkdir(join(oldData, "task-writes"), { recursive: true });
  await mkdir(newData);
  await writeFile(join(root, "custom", "plugins.json"), JSON.stringify({ plugins: [
    { name: "bitrix24-read", enabled: oldEnabled, trusted: true },
    { name: "bitrix24", enabled: true, trusted: false },
  ] }));
  const oldEnv = join(plugins, "bitrix24-read.env");
  const newEnv = join(plugins, "bitrix24.env");
  await writeFile(oldEnv, "BITRIX24_WEBHOOK_BASE_URL=https://portal.example.test/rest/123/synthetic\n", { mode: 0o600 });
  return { root, oldData, newData, oldEnv, newEnv };
}

test("migration preserves settings, receipts and legacy defaults without touching the old install", async (t) => {
  const f = await fixture(t);
  await writeFile(join(f.oldData, "settings.json"), '{"schema":1}');
  await writeFile(join(f.oldData, "task-writes", "receipt.json"), '{"state":"unknown"}');
  await writeFile(join(f.oldData, "panels-service.lock"), "");
  await migrateInstall(f.root);
  assert.equal(await readFile(join(f.newData, "settings.json"), "utf8"), '{"schema":1}');
  assert.equal(await readFile(join(f.newData, "task-writes", "receipt.json"), "utf8"), '{"state":"unknown"}');
  assert.match(await readFile(f.newEnv, "utf8"), /BITRIX24_SETTINGS_DEFAULTS=legacy\n/u);
  assert.equal((await stat(f.newEnv)).mode & 0o777, 0o600);
  assert.doesNotMatch(await readFile(f.oldEnv, "utf8"), /SETTINGS_DEFAULTS/u);
  await assert.rejects(stat(join(f.newData, "panels-service.lock")), /ENOENT/u);
  await assert.rejects(migrateInstall(f.root), /уже есть конфигурация/u);
});

test("migration refuses an active old install or an unfinished employee operation", async (t) => {
  const active = await fixture(t, true);
  await assert.rejects(migrateInstall(active.root), /Отключите bitrix24-read/u);
  const idle = await fixture(t);
  await writeFile(join(idle.oldData, "employees.json"), '{"drafts":{"one":{"state":"queued"}}}');
  await assert.rejects(migrateInstall(idle.root), /дождитесь завершения кадровых операций/u);
  await assert.rejects(stat(idle.newEnv), /ENOENT/u);
});

test("migration leaves other processes' in-progress copy alone", async (t) => {
  const f = await fixture(t);
  await mkdir(join(f.root, "custom", ".bitrix24-migration.lock"));
  await assert.rejects(migrateInstall(f.root), /перенос Bitrix24 уже запущен/iu);
  await assert.rejects(stat(f.newEnv), /ENOENT/u);
});
