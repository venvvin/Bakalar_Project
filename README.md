# Bakalársky projekt

**Informačný systém pre odovzdávanie a automatizované hodnotenie riešení z programovania**

## Technológie

- Backend: Python, FastAPI, SQLAlchemy, Alembic
- Frontend: React, TypeScript, Vite, Tailwind CSS
- Databáza: PostgreSQL
- Kontajnery: Docker Compose
- Testovanie e-mailov: Mailpit

## 1. Požiadavky

Pred spustením je potrebné nainštalovať Git, Python 3, Node.js (s npm) a Docker Desktop s Docker Compose.

## 2. Stiahnutie projektu

```bash
git clone https://github.com/venvvin/Bakalar_Project.git
cd Bakalar_Project
```

Ak už je projekt stiahnutý, stačí otvoriť jeho koreňový adresár. V prípade potreby prepnite na vetvu obsahujúcu aktuálnu implementáciu.

## 3. Spustenie Docker kontajnerov

Spustite Docker Desktop. V adresári obsahujúcom `docker-compose.yml` vykonajte:

```bash
docker compose up -d
docker compose ps
```

Tým sa spustia služby definované v Docker Compose vrátane databázy PostgreSQL a Mailpit.

## 4. Spustenie backendu

Otvorte nový terminál v koreňovom adresári projektu:

```bash
cd backend
python -m venv .venv
```

Aktivácia virtuálneho prostredia vo Windows (PowerShell):

```powershell
.\.venv\Scripts\Activate.ps1
```

Aktivácia v macOS / Linux:

```bash
source .venv/bin/activate
```

Nainštalujte závislosti:

```bash
python -m pip install -r requirements.txt
```

Pred spustením nastavte konfiguračné premenné backendu podľa aktuálnej konfigurácie projektu, najmä pripojenie k databáze a JWT secret. Ak repozitár obsahuje `.env.example`, použite ho ako vzor pre lokálny `.env`. Citlivé údaje neukladajte do Git repozitára.

Aplikujte existujúce databázové migrácie:

```bash
alembic upgrade head
```

Spustite FastAPI server:

```bash
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8001
```

Backend nechajte spustený v samostatnom termináli.

## 5. Spustenie frontendu

Otvorte ďalší terminál v koreňovom adresári projektu:

```bash
cd frontend
npm install
npm run dev
```

Otvorte adresu zobrazenú v termináli Vite (štandardne http://localhost:5173).

## 6. Lokálne adresy služieb

| Služba | Adresa |
| --- | --- |
| Frontend | http://localhost:5173 |
| Backend | http://127.0.0.1:8001 |
| Swagger UI | http://127.0.0.1:8001/docs |
| Kontrola API | http://127.0.0.1:8001/api/health |
| Kontrola databázy | http://127.0.0.1:8001/api/db-check |
| Mailpit | http://127.0.0.1:8025 |
| PostgreSQL | 127.0.0.1:5432 |

## 7. Opätovné spustenie projektu

Pri ďalšom spustení nie je potrebné znova vytvárať virtuálne prostredie ani inštalovať závislosti, pokiaľ sa nezmenili.

1. Spustite Docker Desktop a `docker compose up -d`.
2. V adresári `backend` aktivujte `.venv`, vykonajte `alembic upgrade head` a spustite `python -m uvicorn main:app --reload --port 8001`.
3. V adresári `frontend` spustite `npm run dev`.

## 8. Zastavenie projektu

Backend a frontend zastavte pomocou `Ctrl+C` v príslušných termináloch. Docker kontajnery zastavte príkazom:

```bash
docker compose stop
```

Príkaz `docker compose down -v` nepoužívajte, ak chcete zachovať údaje uložené v databázovom Docker volume.

## 9. Riešenie problémov

- Ak backend nedokáže nadviazať spojenie s databázou, skontrolujte `docker compose ps` a konfiguráciu pripojenia.
- Ak príkaz `alembic` nie je dostupný, aktivujte virtuálne prostredie a nainštalujte závislosti.
- Ak frontend nedokáže komunikovať s API, skontrolujte, či backend beží na porte 8001 a či konfigurácia Vite proxy smeruje na tento port.
- Ak je port 5173 obsadený, použite adresu zobrazenú v termináli Vite.

