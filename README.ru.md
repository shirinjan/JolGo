# JolGo

[English](README.md) · [Кыргызча](README.ky.md) · [Русский](README.ru.md)

Адаптивный путеводитель по Кыргызстану: каталог, карта, план и бюджет, демонстрационные заявки, события и серверный check-in. RU / EN / KY, KGS / USD. Фотографии, шрифт и карта входят в проект.

**MVP 0.2.0 для хакатона.** Реальные сообщения, платежи и подтверждения поставщиков не подключены. Check-in создаёт события в демо-журнале и не является службой спасения.

Установите Docker Engine + Compose v2 или Docker Desktop, затем из этой папки:

```bash
docker compose up -d --build --wait --wait-timeout 90
```

Откройте **http://localhost:3000**. Для остановки: `docker compose stop`; для повторного запуска: `docker compose up -d --wait`. Не используйте `down -v` для обычной остановки: он удаляет том с данными.

Стек: React, Vite, Leaflet, Node.js, SQLite WAL, Docker Compose. В Docker тесты и сборка выполняются автоматически. Для разработки без Docker нужны Node 24.13+, `npm ci`, `npm run dev`. Проверки: `npm run verify`.

Основные технические документы доступны на английском в корне проекта. [Русские инструкции](docs/ru/README.md), [эксплуатация](docs/ru/OPERATIONS.md), [архитектура](docs/ru/ARCHITECTURE.md), [тесты](docs/ru/TESTING.md), [границы MVP](docs/ru/SCOPE.md), [демонстрация](docs/ru/DEMO.md).
