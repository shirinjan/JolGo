# JolGo

[English](README.md) · [Кыргызча](README.ky.md) · [Русский](README.ru.md)

Кыргызстан боюнча саякат үчүн адаптивдүү веб-тиркеме: жерлердин каталогу, сапар планы, бюджет, демо брондоо, иш-чаралар, офлайн обзордук карта жана сервердик check-in. Интерфейс KY / RU / EN тилдеринде, баалар KGS / USD менен көрсөтүлөт.

**Хакатон үчүн MVP 0.2.0.** SMS/email, төлөм жана чыныгы брондоо кошулган эмес. Билдирүүлөр демо журналда гана көрсөтүлөт. Бул куткаруу кызматы эмес.

## Docker менен иштетүү

Docker Engine + Compose v2 же Docker Desktop керек. Ушул папкадан аткарыңыз:

```bash
docker compose up -d --build --wait --wait-timeout 90
```

**http://localhost:3000** дарегин ачыңыз. Биринчи чогултуу көз карандылыктарды жүктөп, тесттерди иштетет. Маалыматтар өзүнчө Docker томунда сакталат.

```bash
docker compose stop
docker compose up -d --wait
```

`down -v` буйругун кадимки токтотуу үчүн колдонбоңуз: ал базаны өчүрөт. GPS жана офлайн-кэш localhost же HTTPS аркылуу иштейт.

## Технологиялар жана текшерүү

React, Vite, Leaflet, Node.js, SQLite WAL, Docker Compose. Docker жок болсо, Node 24.13+ керек:

```bash
npm ci
npm run dev
npm run verify
```

Интерфейс: http://localhost:5173. API: http://localhost:3000. Даяр `dist/` үчүн `npm start` жетиштүү.

[Демо сценарий](DEMO.ky.md). Толук техникалык документтер англисче: [иштетүү жана backup](OPERATIONS.md), [API](ARCHITECTURE.md), [тесттер](TESTING.md), [MVP чектери](SCOPE.md). Сүрөттөрдүн булактары жана лицензиялары `public/image-credits.json` файлында сакталган.
