# Compatibility

Compatibility is claimed only for combinations that are exercised by automated checks or an
explicit live smoke test.

Стабильный выпуск **1.0.0** включает кадровые карточки в личном Telegram-чате
владельца Ивы с доставкой нажатий через Telegram-poll. Для этой функции требуется
поддержка rich-кнопок. Обычные сценарии плагина работают без iva-panels.

На Иве 0.5.9 проверены установка 1.0.0-rc.3, обнаружение MCP-инструментов,
диагностика с рабочим вебхуком и ответ в Telegram. Проверки 1.0.0 в CI используют
синтетический портал для приглашения, правки профиля, увольнения, отмены,
контрольного чтения и защиты от повтора. Полный кадровый цикл с записью на рабочем
портале для 1.0.0 отдельно не подтверждён. Датированные записи ниже относятся
к указанным в них версиям.

| Component | Version or mode | Evidence | Status |
| --- | --- | --- | --- |
| Iva | 0.3.34 | historical MCP lifecycle without the current native button flow | legacy; current button flow not supported |
| Iva | 0.4.0 | native Telegram HITL, plugin lifecycle, `iva doctor` and MCP proxy | supported |
| Iva | installed stable; exact version not recorded | manual task creation and completion check on 2026-10-04 | live evidence limited to these two actions; not a full compatibility certification |
| Node.js | 24 | CI typecheck, tests, build and stdio MCP smoke test | supported for development |
| Bitrix24 Tasks REST | current task, comment, checklist and attachment APIs | official contract review and synthetic contract tests | supported for documented read-only tools |
| Bitrix24 new task card | module `tasks 25.700.0+` discussion model | `CHAT_ID` discovery, official `im.dialog.messages.get` contract, synthetic system-event test and manual portal check | supported for bounded discussion and change-event reading |
| Bitrix24 task documents | current task/chat/comment/checklist file APIs | official contracts and synthetic list, search and download tests | supported contract; live file transfer pending |
| Bitrix24 task writes | 0.7.0: established Tasks REST plus IM v2 upload | synthetic tests; manual creation and completion check on 2026-10-04 | stable; other write/upload live scenarios not separately verified |
| Iva file delivery plugin | existing `iva-file-delivery` MCP tools | checked local plugin contract and 50 MiB/path limits | required for Telegram document delivery |
| PDF and Office rendering | `pdftoppm`, plus LibreOffice for Office files | PDF binary available in development; Office renderer not present there | optional server dependencies; Office visual rendering pending live check |
| Bitrix24 REST 3.0 | `/rest/api/...` | official docs review at `b24restdocs@de91707`; task list filtering is documented only for `id` | evaluated and deliberately not selected for the current read contract |

The plugin uses an explicit allowlist across Tasks, IM, workgroups, users, departments and
Drive. The new-card discussion adapter uses the `CHAT_ID` exposed by established
`tasks.task.get`, then reads the linked chat with `im.dialog.messages.get`. It does not switch
the general task contract to `/rest/api/`; REST 3.0 has a different URL, field and pagination
contract and is not selected automatically. The adapter decision is recorded in
[ADR-0006](adr/0006-rest-v3-adapter-boundary.md).

New Iva or Bitrix24 releases are not considered supported merely because the plugin starts.
Before updating this matrix, run the full project check and the relevant clean-install,
upgrade, rollback and live read smoke tests.

## Кандидат 1.1.0 для Marketplace

Ива 0.5.15 поддерживает установку из каталога по SHA и запуск локальных MCP и службы.
Настройка выполняется из поставленного `setup.mjs`, обновление плагина — из терминала
по выбранному SHA. Для записи задач нужны rich-кнопки в личном Telegram-poll.
Результаты и команды для 1.0.0 и более ранних версий относятся к тем выпускам.

## Форматирование и превью

Предварительная версия 0.7.0-rc.2 направляет отчёты через встроенный навык Iva rich-replies.
На клиентах без поддержки rich применяется текстовое представление Ивы. Плагин
не отправляет Telegram-сообщения самостоятельно. Обновление native ask_question после
выбора реализуется отдельно в Telegram-канале Ивы; опубликованная 0.4.11 ещё оставляет
превью с кнопками. Статус выбора не заменяет проверку результата операции.

Предварительная 0.7.0-rc.2: update существующей карточки/чек-листа, общий batch и восстановление
каталога вложений проверены синтетически. Новый сценарий на живом портале не выполнялся.
Ручная проверка 4 октября подтвердила комментарий и создание чек-листа в прежней версии,
но показала отсутствие редактирования, ошибку конфигурации загрузки и отдельные подтверждения.
Новая реализация устраняет эти причины; совместимость IM v2 upload с конкретным порталом
требует живой проверки после установки.

Prerelease 0.7.0-rc.4 adds project stages and bounded chat deletion. Synthetic tests cover
complete checklist batches with documented null responses, portal-based reassignment,
stage permissions and stale previews, chat/file membership, file-delete no-op detection
and receipt replay. These changes have not been installed or live verified; validation is synthetic (132 tests and bundle discovery).
Native approval cards use plain text; rich-replies rendering applies to reports separately.

Prerelease 0.7.0-rc.5 adds compact previews, account-email labels, readable dates and explicit
named checklist roots. Validation covers 141 synthetic tests and real stdio MCP discovery.
Live formatting and checklist writes have not been verified for this release.
Native question rich formatting remains a host-channel dependency; ordinary rich reports
follow the plugin skill. Older pending drafts require fresh confirmation after upgrade.

Prerelease 0.7.0-rc.6 adds rich task approval through existing Iva rich-replies/outbox and
private Telegram-poll callbacks. Local Iva 0.4.11 source confirms this route; this is distinct
from native HITL and is not claimed for webhook-only or groups (use native there).
Validation includes 145 synthetic tests, real bundle MCP discovery and a plugin-preview
round-trip through actual Iva outbox with a fake transport. Binding, escaping, cancellation,
expiry, snapshot and replay are covered; a complete live model/Telegram button/portal write is not yet verified.

RC7 refines rich preview block spacing and adds position/department context for responsible
people. Synthetic tests cover block continuations, department deduplication and unavailable
metadata fallback. Names require granted department scope; it is optional for task writes.
A manual RC6 check confirmed rendered rich task approval; the complete apply/replay matrix was not exercised.
RC7 was verified installed on 4 October 2026: HTTP MCP reports 0.7.0-rc.7,
26 tools and a successful connection check; Iva doctor reports no failures.
Stable 0.7.0 preserves RC7 behavior. This smoke does not certify the complete live
write/button/replay matrix or new position/department rendering.

## Отдельное меню настроек (предварительный выпуск 0.7.1-rc.1)

Предварительный выпуск 0.7.1-rc.1 реализует отдельные rich-карточки через существующий private Telegram-poll,
без изменений ядра. Synthetic tests проверяют навигацию, callback limits, actual MCP вызовы,
TTL/revision/identity/replay, persistence/migration, write-policy и минимизацию полей.
Собранный stdio MCP проверяется через listTools/callTool (27 tools).
Все 6 карточек проверены через локальный Outbox Ивы с fake transport: exact rich delivery
и безопасный текстовый fallback. Это не отправка в Telegram. Живой Telegram-тап, установка 0.7.1-rc.1
и изменение задач на портале этой работой не проверены; stable 0.7.0 не получает
меню автоматически. Native fallback использует прежний ask_question контракт.


## Карточка обновления (0.7.1-rc.2)

Rich update tests проверяют escaped host data, copyable command, callback limits и
exact reply guards/replacement/native fallback. Проверяется actual MCP schema/forwarding.
Установка и живое Telegram-нажатие RC2 этой работой не выполнялись. Оформление первой
карточки обновления определяется установленной прежней версией, а не candidate bundle.


## Кандидат 0.9.0-rc.1 и API экранов

Кандидат 0.9.0-rc.1 добавляет MCP `bitrix24_screen` (28 tools при полной конфигурации).
Прямая команда `/bitrix` требует экспериментального API Ивы; штатная 0.4.11 его не содержит.
Прежний `bitrix24_settings`/skill остаётся fallback после возврата на штатное ядро.
Контракт, проверки владельца/ревизии и ограничения: [PLUGIN_SCREENS](PLUGIN_SCREENS.md).

## Panels API 0.9.0-rc.2

Общий iva-panels/v2 добавлен в предварительную 0.9.0-rc.2. Контрактные тесты
проверяют реальный Unix socket, CAS с обычным меню, отмену, повтор/restart и атомарную
квитанцию. Требуется Panels 0.2.0-dev.1 и dynamicPanels. Живой Telegram-сценарий
нового API пока не проверен; синтетический полный Bridge 0.4.14/fa558655
→ собранный Router Panels dev.2 → настоящий bundle Bitrix v2 прошёл локально
(cancel/confirm/duplicate/restart Router/shared legacy policy). Прежние доказательства legacy меню на него не переносятся.
[Зависимости службы и ограничение downgrade](PANELS.md).

## Стабильная 0.9.0

Выпуск сохраняет API RC2. Контрактные тесты, собранный socket-сервис и MCP,
отмена/подтверждение/повтор после restart через stock Bridge проверяются в CI.
Матрица Panels закреплена на штатных 0.4.11/0.4.12/0.4.14; управление плагинами
доступно только на проверенных exact SHA 0.4.12/0.4.14. Свежий ручной v2 confirm
на рабочем сервере и полная live-матрица операций записи не проверены.


## 0.10.0-rc.1: сотрудники (история первого RC)

Локальные синтетические тесты проверяют диалоговые черновики, approximate lookup,
подтверждение через настоящий Unix socket, очередь/intent/replay и read-back с fake Bitrix.
Настоящий MCP client проверяет discovery и callTool; compiled bundle проверяется отдельно.
27 октября 2026 RC установлен на Iva 0.5.7 (тот же upstream commit, штатная
пересборка состава). Проверены активные службы, HTTP health, read-only doctor
(31 ok, 0 warn/fail), discovery новых MCP tools и чтение рабочих Panels socket-экранов.
На этапе первого RC управление сотрудниками оставалось выключенным до подтверждения.
Живые Telegram-нажатия и новый диалог тогда ещё не были приняты;
этот smoke подтверждает установку и чтение, а не всю матрицу операций.
Требуется Panels с iva-panels/v2 и dynamicPanels. Старые проверки задач не считаются
проверкой новых полномочий. На момент этой проверки стабильной была 0.9.0.

Финальный локальный gate: 198 тестов, typecheck, stdio discovery/callTool и полный
compiled MCP + Unix socket workflow с синтетическим Bitrix; npm audit — 0 уязвимостей.
Отдельно пройден реальный generic client/provider Panels 0.2.0 с собранным плагином:
навигация, предложение, confirm, квитанция принятия и чтение результата. Это локальная
проверка протокола, не живой Telegram/Bridge smoke на установленной Иве.

## 0.10.0-rc.2: карточки в чате

Выбор подразделений возвращает rich-разметку: нумерованные варианты и полные пути
в тексте, короткие кнопки «Отдел 1», «Отдел 2», «Отмена». Выбор не подтверждает запись.
После preview Ива вызывает employee_draft op=present. Panels 0.3.0-rc.1 с dynamicPanels
показывает проверенное превью сразу в личном чате, без переходов по каталогу.
Panels служит общим транспортом кнопок; проверка прав, данных, очередь и REST остаются
у Bitrix-плагина. Настоящее нажатие связано с владельцем, сообщением, revision и TTL.
MCP apply не добавлен. При недоступной/неоднозначной доставке заявка сохраняется;
повторная отправка автоматически не выполняется. Поддерживается один настроенный
владелец Panels; неоднозначный адресат отклоняется. Panels 0.2.0 сохраняет старый
каталог заявок для восстановления, но не умеет новый chat transport.

RC4 additionally checks the actual compiled MCP discovery schema: employee_draft exposes
op, action, draftId, version and fields from an object-root schema. A discriminated union
at the root previously advertised an empty object despite accepting direct calls. Strict
operation-specific validation remains in the handler; malformed combinations still fail.

RC4 with Panels 0.3.0-rc.2 was installed on stock Iva 0.5.7 on 27 October 2026.
Read-only postflight verified exact plugin artifacts, eight active services, three HTTP
health endpoints, the private chat socket and actual compiled MCP discovery fields.
Iva doctor reported 31 ok, 0 warn/fail. Existing configuration and saved draft states
were preserved. The operator sent no live card or invitation; human Telegram acceptance
was pending at that read-only checkpoint. Stable releases are unchanged.

## Сотрудники: проверенная связка

Это историческая приёмка RC4. Самостоятельный путь RC2 описан в конце документа;
она не заменяет его отдельную живую проверку.

| Компонент | Версия | Поддерживаемый сценарий |
| --- | --- | --- |
| Bitrix-плагин | 0.10.0-rc.4 | Приглашения и изменение профилей |
| Iva | 0.5.7 | Диалог, уточнения и оформление сообщений |
| Panels | 0.3.0-rc.2 | Карточка подтверждения прямо в чате |
| Канал | Личный Telegram-чат | Выбор подразделения и подтверждение приглашения |

Управление сотрудниками включается отдельно. Для webhook нужны `user` и `department`,
а для подключённого аккаунта — права на соответствующие кадровые действия.
[Подключение и настройка](EMPLOYEES.md#подключить-сценарий).

### Область проверок

Диалог и карточки проверены в Telegram на указанной связке. Автоматические проверки
охватывают 201 тест, MCP discovery/callTool, собранный Unix socket, очередь и чтение
результата с синтетическим порталом. Проверены показ превью без записи, привязка
подтверждения и защита от повторного эффекта.

Эта проверка охватывала диалог и карточки в личном Telegram. Изменения профиля
на рабочем портале, другие каналы и доставка письма требуют отдельных проверок.

## 1.0.0-rc.1: увольнение

Добавлено отдельное действие dismiss без расширения REST allowlist. Синтетические
сценарии проверяют уточнение ID, отдельное подтверждение, ACTIVE=N, неактивный
read-back (включая UF_DEPARTMENT=[0]), отмену, изменение цели и устаревший профиль,
отзыв прав, защиту аккаунта webhook, отказ API и неизвестный исход без повторов.
Собранный MCP и настоящий Unix socket проходят полный invite → dismiss → replay.
Полный набор: 216 тестов. Отдельно проверен общий транспорт Panels с синтетическим
увольнением: карточка, реальный обработчик подтверждения, очередь и отсутствие повтора.

В этой серии проверок использовали синтетический портал. Для этого кандидата
транспорт подтверждения через Panels требовал
iva-panels/v2, chat-v1 и dynamicPanels; минимальный проверенный транспорт — 0.3.0-rc.2.

## 1.0.0-rc.2: самостоятельное подтверждение

Приглашения, профили и увольнения используют rich reply и текущий owner turn без
плагина iva-panels. Настройки, задачи и updater также имеют собственные MCP инструменты.
Токены сохраняются до показа; повтор/рестарт/просрочка/правка/отзыв политики проверяются
синтетически. Независимое доказательство физического нажатия не предоставляется.
Собственная служба Bitrix с историческим именем panels сохраняется для очереди и
совместимости старых данных/API. Чат-предложения нельзя подтвердить legacy RPC.
RC2 установлен на Иве 0.5.9. На сервере проверили обнаружение MCP-инструментов
и состояние служб. Кадровая запись с рабочим порталом оставалась вне проверки.


## 1.0.0-rc.3: диагностика доступа

Экран «Возможности» и MCP используют один отчёт о правах вебхука и настройках плагина.
Доступ к объектам и право выполнять кадровые операции зависят от пользователя Bitrix24.
Существующая регистрация `bitrix24-read` совместима с обновлением.
