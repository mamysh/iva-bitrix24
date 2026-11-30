#!/usr/bin/env bash
set -Eeuo pipefail

PLUGIN_NAME="bitrix24"
PLUGIN_SHA="${1:-}"
if [[ $# != 1 || ! "$PLUGIN_SHA" =~ ^[a-f0-9]{40}$ ]]; then
  printf '%s\n' 'Использование: bash install.sh <полный SHA проверенного коммита Bitrix24>' >&2
  exit 2
fi
PLUGIN_SOURCE="mamysh/iva-bitrix24/plugin@$PLUGIN_SHA"
TTY_DEVICE=/dev/tty
ROLLBACK_PENDING=0
HAD_ENV=0
ENV_FILE=""
BACKUP_FILE=""
SETUP_SNAPSHOT=""

green='\033[0;32m'
yellow='\033[0;33m'
red='\033[0;31m'
bold='\033[1m'
reset='\033[0m'

say() { printf '%b\n' "$*" >&3; }
ok() { say "${green}✓${reset} $*"; }
warn() { say "${yellow}!${reset} $*"; }
die() { say "${red}✗${reset} $*"; exit 1; }

rollback_config() {
  if [[ "$ROLLBACK_PENDING" != 1 || -z "$ENV_FILE" ]]; then return; fi
  if [[ "$HAD_ENV" == 1 && -f "$BACKUP_FILE" ]]; then
    install -m 600 "$BACKUP_FILE" "$ENV_FILE" 2>/dev/null || true
  else
    rm -f -- "$ENV_FILE" 2>/dev/null || true
  fi
  rm -f -- "$BACKUP_FILE" 2>/dev/null || true
}

on_exit() {
  local status=$?
  rollback_config
  if [[ -n "$SETUP_SNAPSHOT" ]]; then
    rm -f -- "$SETUP_SNAPSHOT/setup.mjs"
    rmdir -- "$SETUP_SNAPSHOT"
  fi
  exit "$status"
}

trap on_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

[[ -r "$TTY_DEVICE" && -w "$TTY_DEVICE" ]] || {
  printf '%s\n' "Для установки нужен интерактивный терминал. Подключитесь к серверу Iva по SSH и повторите команду." >&2
  exit 1
}
exec 3<>"$TTY_DEVICE"

say "${bold}Установка Bitrix24-плагина для Iva${reset}"
say ""
say "Установщик добавит плагин интеграции задач и документов, проверит входящий webhook и запустит его через штатные команды Iva."
say "Webhook вводится скрыто и не попадёт в историю команд или чат."
say ""

if [[ "${EUID:-$(id -u)}" == 0 ]]; then
  die "Не запускайте установщик от root. Войдите под тем пользователем, от которого установлена Iva."
fi

IVA_COMMAND="$(command -v iva || true)"
[[ -n "$IVA_COMMAND" && -f "$IVA_COMMAND" ]] || die "Команда iva не найдена. Сначала установите и запустите Iva."

NODE_COMMAND="$(command -v node || true)"
if [[ -z "$NODE_COMMAND" ]]; then
  NODE_COMMAND="$(sed -n 's/^exec "\([^"]*\)" .*$/\1/p' "$IVA_COMMAND" | tail -n 1)"
fi
[[ -n "$NODE_COMMAND" && -x "$NODE_COMMAND" ]] || die "Не найден Node.js, которым запущена Iva."

IVA_DATA_DIR="${IVA_BITRIX24_DATA_DIR:-}"
if [[ -z "$IVA_DATA_DIR" ]]; then
  IVA_DATA_DIR="$("$NODE_COMMAND" --input-type=module -e '
    import { readFileSync } from "node:fs";
    const source = readFileSync(process.argv[1], "utf8");
    const match = /^IVA_DATA="((?:\\.|[^"])*)"$/mu.exec(source);
    if (!match) process.exit(2);
    const value = match[1].replace(/\\(["\\$`])/gu, "$1");
    if (!value.startsWith("/") || /[\0\r\n]/u.test(value)) process.exit(3);
    process.stdout.write(value);
  ' "$IVA_COMMAND")" || die "Не удалось определить каталог данных Iva. Обновите Iva и повторите установку."
fi

PLUGINS_STATE="$IVA_DATA_DIR/custom/plugins.json"
PLUGIN_DIR="$IVA_DATA_DIR/custom/plugins/$PLUGIN_NAME"
ENV_FILE="$IVA_DATA_DIR/custom/plugins/$PLUGIN_NAME.env"
BACKUP_FILE="$IVA_DATA_DIR/custom/plugins/.$PLUGIN_NAME.env.backup-$$"
[[ "$IVA_DATA_DIR" == /* && "$IVA_DATA_DIR" != *$'\n'* ]] || die "Каталог данных Iva должен быть абсолютным безопасным путём."

IVA_ATTACHMENTS_ROOT="${IVA_BITRIX24_ATTACHMENTS_ROOT:-}"
if [[ -z "$IVA_ATTACHMENTS_ROOT" ]]; then
  IVA_ATTACHMENTS_ROOT="$("$NODE_COMMAND" --input-type=module -e '
    import { readFileSync } from "node:fs";
    import { parseEnv } from "node:util";
    import { isAbsolute, resolve } from "node:path";
    const wrapper = readFileSync(process.argv[1], "utf8");
    const match = /^IVA_ROOT="((?:\\.|[^"])*)"$/mu.exec(wrapper);
    if (!match) process.exit(2);
    const home = match[1].replace(/\\(["\\$`])/gu, "$1");
    if (!isAbsolute(home) || /[\0\r\n]/u.test(home)) process.exit(3);
    const settings = parseEnv(readFileSync(resolve(home, ".env"), "utf8"));
    const configured = settings.ASSISTANT_VAULT_DIR || "vault";
    const vault = isAbsolute(configured) ? configured : resolve(home, configured);
    process.stdout.write(resolve(vault, "attachments"));
  ' "$IVA_COMMAND")" || die "Не удалось определить каталог вложений Iva. Укажите IVA_BITRIX24_ATTACHMENTS_ROOT как абсолютный путь к vault/attachments и повторите установку."
fi
[[ "$IVA_ATTACHMENTS_ROOT" == /* && "$IVA_ATTACHMENTS_ROOT" != *$'\n'* ]] || die "Каталог вложений Iva должен быть абсолютным безопасным путём."
mkdir -p -- "$IVA_ATTACHMENTS_ROOT" || die "Не удалось подготовить каталог вложений Iva."
if [[ -e "$IVA_DATA_DIR/custom/plugins/bitrix24-read.env" && ! -e "$ENV_FILE" ]]; then
  die "Обнаружена прежняя установка bitrix24-read. Перенесите её по инструкции docs/SETUP.md."
fi

say "${bold}Шаг 1 из 4. Установка плагина${reset}"
installed_ref() {
  "$NODE_COMMAND" --input-type=module -e '
    import { readFileSync } from "node:fs";
    const [stateFile, name, source, sha] = process.argv.slice(1);
    let state;
    try { state = JSON.parse(readFileSync(stateFile, "utf8")); }
    catch (error) {
      if (error.code === "ENOENT") { console.log("absent"); process.exit(); }
      throw error;
    }
    const entry = state.plugins.find(item => item.name === name);
    console.log(!entry ? "absent" : entry.source === source && entry.sha === sha && entry.ref === sha ? "exact" : "different");
  ' "$PLUGINS_STATE" "$PLUGIN_NAME" "$PLUGIN_SOURCE" "$PLUGIN_SHA"
}

case "$(installed_ref)" in
  exact) ok "Проверенный SHA уже установлен." ;;
  absent)
    say "На вопрос Iva о запуске процессов ответьте «нет»: доверие выдаётся после настройки webhook."
    "$IVA_COMMAND" plugin add "$PLUGIN_SOURCE" <&3 >&3 2>&3 || die "Iva не смогла установить закреплённый плагин."
    ;;
  *) die "Установлен другой источник или SHA. Для смены версии следуйте docs/SETUP.md." ;;
esac
[[ "$(installed_ref)" == exact ]] || die "SHA установленного плагина не совпадает с выбранным."
SETUP_PROGRAM="$PLUGIN_DIR/setup.mjs"
[[ -f "$SETUP_PROGRAM" && ! -L "$SETUP_PROGRAM" ]] || die "В установленном коммите отсутствует обычный setup.mjs."
SETUP_SNAPSHOT="$(mktemp -d)" || die "Не удалось создать временный каталог для мастера."
install -m 600 "$SETUP_PROGRAM" "$SETUP_SNAPSHOT/setup.mjs" || die "Не удалось подготовить копию мастера."
SETUP_PROGRAM="$SETUP_SNAPSHOT/setup.mjs"
expected_setup="$(curl --fail --silent --show-error --proto '=https' --max-time 30 \
  "https://raw.githubusercontent.com/mamysh/iva-bitrix24/$PLUGIN_SHA/plugin/setup.mjs" |
  "$NODE_COMMAND" -e 'const hash=require("node:crypto").createHash("sha256");process.stdin.pipe(hash).setEncoding("hex").pipe(process.stdout)')" ||
  die "Не удалось получить контрольную сумму setup.mjs выбранного SHA."
installed_setup="$("$NODE_COMMAND" -e 'process.stdout.write(require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync(process.argv[1])).digest("hex"))' "$SETUP_PROGRAM")"
[[ "$expected_setup" =~ ^[a-f0-9]{64}$ && "$installed_setup" == "$expected_setup" ]] || die "Установленный setup.mjs отличается от файла в выбранном коммите."
say ""
say "${bold}Шаг 2 из 4. Подготовка Bitrix24${reset}"
say "1. В Bitrix24 создайте отдельного пользователя интеграции или выберите пользователя с минимальными правами."
say "2. Откройте: Приложения → Ресурсы разработчика (Developer resources)."
say "3. Откройте: Готовые сценарии (Common use cases) → Другое (Other) → Входящий webhook."
say "4. На шаге Права доступа (Assign permissions) обязательно добавьте Задачи — scope task."
say "5. Для действий с задачами добавьте Пользователи (минимальные) — scope user_brief."
say "   Для дополнительных возможностей добавьте только нужные права:"
say "   Чат и уведомления (im) — обсуждения и отправка файлов в чат задачи;"
say "   Рабочие группы социальной сети (sonet_group) — проекты и группы;"
say "   Пользователи (минимальные) (user_brief) — имена, должности и подразделения;"
say "   Пользователи (базовые) (user_basic) — вместо user_brief, если нужен email сотрудника;"
say "   Плагин не запрашивает телефоны и фотографии даже с user_basic."
say "   Структура компании (department) — подразделения; Диск (disk) — метаданные и загрузка файлов."
say "   Смена ответственного проверяется по правам портала; department нужен только для названий подразделений."
say "   Без дополнительных прав базовое чтение задач продолжит работать; действия требуют user_brief."
say "   Scope разрешает REST-методы, а видимые объекты определяются правами пользователя webhook."
say "   Администраторские права не нужны и не рекомендуются."
say "6. Скопируйте полный URL вида https://ваш-портал/rest/ID/СЕКРЕТ."
say ""
say "Не отправляйте этот URL Иве в Telegram: он даёт доступ к задачам от имени пользователя webhook."
say "Официальная инструкция: https://helpdesk.bitrix24.com/open/21133100/"
read -r -p "Когда webhook готов, нажмите Enter. Для отмены нажмите Ctrl-C. " <&3

if [[ -f "$ENV_FILE" ]]; then
  HAD_ENV=1
  install -m 600 "$ENV_FILE" "$BACKUP_FILE"
  prompt="Вставьте новый webhook или нажмите Enter, чтобы проверить сохранённый: "
else
  prompt="Вставьте полный webhook Bitrix24: "
fi
ROLLBACK_PENDING=1

say ""
say "${bold}Шаг 3 из 4. Безопасная настройка${reset}"
IFS= read -r -s -p "$prompt" WEBHOOK_VALUE <&3
say ""
if ! printf '%s\n' "$WEBHOOK_VALUE" | "$NODE_COMMAND" "$SETUP_PROGRAM" "$ENV_FILE" "$IVA_ATTACHMENTS_ROOT"; then
  unset WEBHOOK_VALUE
  die "Конфигурация не изменена. Исправьте проблему и снова запустите эту же команду."
fi
unset WEBHOOK_VALUE

say ""
say "${bold}Шаг 4 из 4. Запуск и проверка${reset}"
say "Iva запустит изолированный MCP-процесс плагина. Он получит только собственный env, PLUGIN_ROOT и PLUGIN_DATA."
read -r -p "Разрешить запуск плагина? [y/N] " TRUST_ANSWER <&3
case "$TRUST_ANSWER" in
  y|Y|yes|YES|Yes|д|Д|да|ДА|Да)
    "$IVA_COMMAND" plugin trust "$PLUGIN_NAME" || die "Iva не смогла запустить плагин; прежняя конфигурация восстановлена."
    ;;
  *)
    warn "Плагин настроен, но оставлен untrusted и пока не может обращаться к Bitrix24."
    warn "Для запуска позже выполните: iva plugin trust $PLUGIN_NAME"
    ROLLBACK_PENDING=0
    rm -f -- "$BACKUP_FILE"
    exit 0
    ;;
esac

ROLLBACK_PENDING=0
rm -f -- "$BACKUP_FILE"

if "$IVA_COMMAND" doctor; then
  ok "Диагностика Iva завершена."
else
  warn "Плагин запущен, но iva doctor нашёл проблему. Посмотрите сообщения выше."
fi

say ""
say "${green}${bold}Готово.${reset} Вернитесь в Telegram к Иве и отправьте ей:"
say ""
say "  ${bold}Покажи настройки Битрикс${reset}"
say ""
say "В версии с меню Ива покажет подключение, возможности, действия и режим персональных полей."
say "Если установленная версия ещё без меню, попросите: Проверь подключение и покажи возможности Bitrix24."
