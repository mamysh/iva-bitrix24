import { readFile, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

function wrapperPath(source: string, name: "IVA_ROOT" | "IVA_DATA"): string | null {
  const raw = new RegExp(`^${name}="((?:\\\\.|[^"\\\\])*)"$`, "mu").exec(source)?.[1];
  if (!raw) return null;
  const path = raw.replace(/\\(["\\$`])/gu, "$1");
  return isAbsolute(path) && !/[\0\r\n]/u.test(path) ? path : null;
}

export async function verifiedIvaPath(dataDir: string, wrapper = join(homedir(), ".local", "bin", "iva")): Promise<string | null> {
  try {
    const source = await readFile(wrapper, "utf8");
    const root = wrapperPath(source, "IVA_ROOT");
    const data = wrapperPath(source, "IVA_DATA");
    if (!root || !data || await realpath(data) !== await realpath(dataDir)) return null;
    if (!(await stat(join(root, "current"))).isDirectory()) return null;
    return await realpath(root);
  } catch { return null; }
}
