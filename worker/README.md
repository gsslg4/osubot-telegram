# danser-go PC Worker

Удалённый воркер для `@osureplaybot`: когда ПК включён (Windows или Linux), бот рендерит реплеи на твоей видеокарте, а когда ПК выключен — автоматически фоллбечится на `o!rdr`.

## Переменные окружения

- `WORKER_URL` — `https://gsslg4.ulan-u.de`
- `WORKER_SECRET` — секрет из `.env` на сервере (`RENDER_WORKER_SECRET`)
- `DANSER_BIN` — путь к `danser-cli` / `danser-cli.exe`
- `DANSER_SONGS_DIR` — путь к папке `osu!/Songs` (если указан, недостающие `.osz` докачиваются автоматически)
- `DANSER_OUT_DIR` — папка `videos` рядом с `danser` (по умолчанию `<DANSER_DIR>/videos`)
- `DANSER_SETTINGS` — имя профиля настроек danser (по умолчанию `default`)

## Запуск

### Windows (PowerShell)
```powershell
$env:WORKER_URL="https://gsslg4.ulan-u.de"
$env:WORKER_SECRET="<RENDER_WORKER_SECRET>"
$env:DANSER_BIN="C:\danser\danser-cli.exe"
$env:DANSER_SONGS_DIR="C:\Users\gsslg4\AppData\Local\osu!\Songs"
node worker/danser-worker.mjs
```

### Linux (systemd --user)
```ini
[Unit]
Description=osubot danser render worker
After=network-online.target

[Service]
Environment=WORKER_URL=https://gsslg4.ulan-u.de
Environment=WORKER_SECRET=<RENDER_WORKER_SECRET>
Environment=DANSER_BIN=/opt/danser/danser-cli
Environment=DANSER_SONGS_DIR=/mnt/windows/osu!/Songs
ExecStart=/usr/bin/node /path/to/osubot-telegram/worker/danser-worker.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
```
