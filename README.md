<p align="center">
  <img src="docs/assets/pulso-ia-logo.svg" alt="Pulso IA" width="360">
</p>

<h1 align="center">Pulso IA</h1>

> Cobranza preventiva: anticipa qué contratos de leasing llegarán a 7+ días de atraso, explica por
> qué y ayuda a cobranzas a actuar a tiempo.

**Hack[CIS] UNI 2026 · Track Fintech · Reto Millennium**

## El problema

El analista de cobranzas de Millennium se entera del atraso cuando ya ocurrió. Queremos combinar la
**telemetría GPS** con el **historial de pagos** para anticipar, con **2 semanas** de margen, qué contratos
llegarán a **7+ días de atraso**, y decirle a cobranzas el **motivo** y la **acción** para cada caso.

Detalle en [`docs/ideas/`](docs/ideas/).

## La solución

Un solo prototipo: **una lista de alertas semanal y una ficha por contrato**.

| Pieza | Aporte |
|-------|--------|
| Modelo híbrido de pagos + movilidad que estima el riesgo | Leo (L4) |
| Reglas Lego para ajustar la priorización desde el panel | Yhoy (Y4) |
| Agente que revisa la evidencia y explica cada alerta | Leo (L5) |
| Alerta semanal para priorizar los contratos con riesgo | Renzo |
| Ficha para registrar el acuerdo con el cliente y su fecha de seguimiento | Sarai |
| Indicador que distingue falta de señal GPS de una caída real de actividad | Leo |
| Apoyo técnico si el cliente confirma una avería | Yhoy |

Flujo completo, del modelo al usuario, en [`apps/backend/README.md`](apps/backend/README.md).

## Estado (entrega: 2 dic 2026)

| Parte | Estado |
|-------|--------|
| Base de datos (auth · risk · cobranza) | ✅ Hecha, con seed de demo |
| API: alertas, reglas Lego, ficha, gestiones, mapa por zonas | ✅ Hecha y probada (47 comprobaciones) |
| Login y roles (admin, supervisor, analista) | ✅ Hecho |
| Ingesta de datos reales (Excel + GPS de la API de Millennium) | 🔄 Contratos cargados; GPS de 4–31 oct descargándose |
| Modelo de riesgo (L4) | 🔄 En curso (equipo de ML) |
| Agente que explica cada alerta (L5) | ⏳ Por hacer (opcional) |
| Web (lista, ficha, mapa, reglas) | ⏳ Por hacer |
| Deploy (API en VPS + web en Vercel) | ⏳ Por hacer |

## Estructura del monorepo

```
.
├── apps/
│   ├── web/              → Panel web para cobranzas (Vercel)
│   └── backend/          → API · FastAPI + PostgreSQL
│       ├── app/          → código de la API (core + módulos auth, alertas, gestiones, politicas)
│       ├── db/           → migraciones, seeds de demo y docker-compose
│       └── scripts/      → usuarios, descarga del GPS y carga de datos reales
├── ml/                   → Datos, notebooks y modelo de riesgo (Python)
│   ├── data/             → Data del reto (IGNORADA por git)
│   ├── notebooks/        → Notebook reproducible
│   └── src/              → Código reutilizable (carga de datos, features, modelo)
└── docs/
    └── ideas/            → Plantillas de design thinking de cada integrante
```

Cada carpeta tiene su propio `README.md`.

## Empezar rápido (backend con datos de demo)

```bash
cd apps/backend
docker compose up -d                                   # Postgres con el esquema y datos ficticios
python -m venv .venv && .venv/Scripts/activate         # Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                                   # completar JWT_SECRET
python -m scripts.usuarios demo                        # claves de admin, supervisor y analista
uvicorn app.main:app --reload                          # http://localhost:8000/docs
```

**Equipo de ML:** lo que el modelo debe escribir en la base está en
[`apps/backend/db/README.md`](apps/backend/db/README.md) → *Contrato con el modelo*. El GPS
disponible va del **1 sep al 31 oct 2026** (hora de Lima); el corte del reto es el **1 nov**.

## Stack

| Capa      | Tecnología                                 | Estado      |
|-----------|--------------------------------------------|-------------|
| Diseño    | Figma                                      | Definido    |
| Web       | Por definir · deploy en **Vercel**         | Por hacer   |
| Backend   | **Python 3.12 · FastAPI · psycopg 3**      | Hecho       |
| Base de datos | **PostgreSQL 15** (Docker en local)    | Hecho       |
| Infra backend | VPS con Docker + Caddy (HTTPS)         | Por hacer   |
| ML        | Python · pandas · (modelo por definir)     | En curso    |

## ⚠️ Datos: lee esto antes de empezar

La data es **real y de la empresa**. Tenemos permiso para usarla en el reto, pero **no se sube al repo**
por seguridad: `ml/data/` está en el `.gitignore`.

**Si te falta la data:** descárgala del **ZIP oficial del reto** y colócala en `ml/data/`
(ver [`ml/data/README.md`](ml/data/README.md)).

- No subas CSV/Excel con datos reales, ni capturas con datos de clientes.
- Limpia las salidas de los notebooks antes de hacer commit (pueden mostrar filas reales).
- Secretos en `.env` (nunca se sube). Comparte un `.env.example` sin valores. El token de la API de
  GPS de Millennium es **confidencial**: solo va en `apps/backend/.env`.
- **Privacidad:** no intentes identificar clientes ni reconstruir domicilios o rutinas. La base no
  guarda coordenadas; el mapa solo muestra zonas de ~11 km con 5 o más contratos.

## Reglas del equipo

- Trabajar cada uno en su carpeta para no pisarnos.
- Ramas por funcionalidad (`feat/web-alertas`, `feat/ml-features`, …) y PR hacia `main`.
