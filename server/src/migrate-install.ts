import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { chmod, copyFile, link, lstat, mkdir, open, readFile, readdir, realpath, rm } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import { parseEnv } from "node:util";

type Entry = { name?: string; enabled?: boolean; trusted?: boolean };

async function info(path: string) {
  try { return await lstat(path); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

async function copyState(source: string, target: string, files: string[]): Promise<void> {
  const metadata = await info(source);
  if (!metadata) return;
  if (metadata.isDirectory()) {
    if (await realpath(source) !== source) throw new Error("Обнаружен нестандартный путь к данным Bitrix24.");
    await mkdir(target, { mode: 0o700 });
    files.push(target);
    for (const name of await readdir(source)) {
      if (name.endsWith(".json")) await copyState(join(source, name), join(target, name), files);
    }
    return;
  }
  if (!metadata.isFile() || await realpath(source) !== source) throw new Error("Обнаружен нестандартный файл данных Bitrix24.");
  await copyFile(source, target, constants.COPYFILE_EXCL);
  files.push(target);
  await chmod(target, 0o600);
}

export async function migrateInstall(data: string): Promise<void> {
  if (!isAbsolute(data)) throw new Error("Укажите абсолютный путь к каталогу данных Ивы.");
  const root = await realpath(resolve(data));
  const custom = join(root, "custom");
  if (await realpath(custom) !== custom) throw new Error("Обнаружен нестандартный путь к реестру Ивы.");
  const lock = join(custom, ".bitrix24-migration.lock");
  try { await mkdir(lock, { mode: 0o700 }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error("Перенос Bitrix24 уже запущен или требует проверки после прерывания.");
    }
    throw error;
  }
  try { await copyStoppedInstall(root, custom); }
  finally { await rm(lock, { recursive: true, force: true }); }
}

async function copyStoppedInstall(root: string, custom: string): Promise<void> {
  const plugins = join(custom, "plugins");
  if (await realpath(plugins) !== plugins) throw new Error("Обнаружен нестандартный путь к плагинам Ивы.");
  const state = JSON.parse(await readFile(join(custom, "plugins.json"), "utf8")) as { plugins?: Entry[] };
  const old = state.plugins?.find(item => item.name === "bitrix24-read");
  const next = state.plugins?.find(item => item.name === "bitrix24");
  if (old?.enabled !== false || !next || next.trusted !== false) {
    throw new Error("Отключите bitrix24-read и добавьте bitrix24 без доверия.");
  }
  const source = join(root, "plugin-data", "bitrix24-read");
  const target = join(root, "plugin-data", "bitrix24");
  const sourceInfo = await info(source);
  if (sourceInfo && (!sourceInfo.isDirectory() || await realpath(source) !== source)) {
    throw new Error("Обнаружен нестандартный путь к данным Bitrix24.");
  }
  const oldEnvPath = join(plugins, "bitrix24-read.env");
  const envPath = join(plugins, "bitrix24.env");
  if (await info(envPath) || (await info(target) && (await readdir(target)).length > 0)) {
    throw new Error("В bitrix24 уже есть конфигурация или данные. Сначала проверьте состояние установки.");
  }
  const oldEnvInfo = await info(oldEnvPath);
  if (!oldEnvInfo?.isFile() || (oldEnvInfo.mode & 0o777) !== 0o600 ||
      await realpath(oldEnvPath) !== oldEnvPath) {
    throw new Error("Для переноса нужен обычный bitrix24-read.env с правами 0600.");
  }
  if (await info(join(source, "update.lock")) || await info(join(source, "task-writes", "lock"))) {
    throw new Error("Перед переносом проверьте незавершённую операцию или обновление.");
  }
  const employeePath = join(source, "employees.json");
  if (await info(employeePath)) {
    if (await realpath(employeePath) !== employeePath) throw new Error("Обнаружен нестандартный файл кадровых данных.");
    const journal = JSON.parse(await readFile(employeePath, "utf8")) as { drafts: Record<string, { state: string }> };
    if (Object.values(journal.drafts).some(draft => draft.state === "queued" || draft.state === "running")) {
      throw new Error("Сначала дождитесь завершения кадровых операций и проверьте квитанции.");
    }
  }
  const env = await readFile(oldEnvPath, "utf8");
  const previousDefaults = parseEnv(env).BITRIX24_SETTINGS_DEFAULTS;
  if (previousDefaults !== undefined && !["legacy", "restricted"].includes(previousDefaults)) {
    throw new Error("В прежней конфигурации указан неизвестный режим по умолчанию.");
  }
  if (!await info(target)) await mkdir(target, { recursive: true, mode: 0o700 });
  if (await realpath(target) !== target) throw new Error("Обнаружен нестандартный путь новых данных Bitrix24.");
  const files: string[] = [];
  const temporaryEnv = join(plugins, `.bitrix24-migrate-${randomUUID()}.tmp`);
  try {
    for (const name of ["settings.json", "settings-offer.json", "employees.json", "task-writes", "panels-offers", "update-jobs"]) {
      await copyState(join(source, name), join(target, name), files);
    }
    const handle = await open(temporaryEnv, "wx", 0o600);
    try {
      await handle.writeFile(previousDefaults === undefined ? `${env.trimEnd()}\nBITRIX24_SETTINGS_DEFAULTS=legacy\n` : env);
      await handle.sync();
    } finally { await handle.close(); }
    await link(temporaryEnv, envPath);
  } catch (error) {
    // A retry must start without a partial destination. The original remains the recovery source.
    // The two plugin entries must stay stopped/untrusted throughout the migration.
    for (const path of files.reverse()) await rm(path, { recursive: true, force: true });
    throw error;
  } finally { await rm(temporaryEnv, { force: true }); }
}
