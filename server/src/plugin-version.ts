import { access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { basename, delimiter, dirname, isAbsolute, join } from "node:path";

const PIN = /^[a-f0-9]{40}$/u;

function sha(value: unknown): string | null {
  return typeof value === "string" && PIN.test(value) ? value : null;
}

type Installation = {
  source?: string;
  ref?: string;
  sha?: string;
  marketplace?: string;
};

export class PluginVersionCheck {
  readonly #root: string;
  readonly #registry: string;

  constructor(env: Readonly<Record<string, string | undefined>>) {
    const root = env.PLUGIN_ROOT;
    if (!root || !isAbsolute(root) || basename(root) !== "bitrix24" ||
        basename(dirname(root)) !== "plugins" || basename(dirname(dirname(root))) !== "custom") {
      throw new Error("UPDATE_ENVIRONMENT_UNAVAILABLE");
    }
    this.#root = root;
    this.#registry = join(dirname(dirname(root)), "plugins.json");
  }

  async check() {
    const manifest = JSON.parse(await readFile(join(this.#root, "plugin.json"), "utf8")) as { version: string };
    const registry = JSON.parse(await readFile(this.#registry, "utf8")) as {
      plugins: (Installation & { name: string })[];
    };
    const entry = registry.plugins.find(item => item.name === "bitrix24");
    if (!entry) throw new Error("PLUGIN_NOT_INSTALLED");

    const pin = sha(entry.ref) ?? sha(entry.source?.split("@").at(1));
    const officeAvailable = await Promise.any(
      (process.env.PATH || "/usr/local/bin:/usr/bin:/bin").split(delimiter)
        .filter(isAbsolute)
        .map(directory => access(join(directory, "libreoffice"), constants.X_OK)),
    ).then(() => true, () => false);
    return {
      ok: true,
      state: pin ? "pinned" : "manual",
      currentSha: sha(entry.sha),
      currentVersion: manifest.version,
      ...(pin ? { ref: pin } : {}),
      officeRenderer: { available: officeAvailable },
      message: pin && entry.marketplace
        ? "Версия закреплена каталогом. Новые версии появляются после ревью. Смену версии выполняет владелец в терминале."
        : "Установленную версию меняет владелец в терминале. Проверьте релиз и выберите полный SHA перед установкой.",
    };
  }
}
