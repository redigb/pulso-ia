# Pulso IA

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

## Estructura del monorepo

```
.
├── apps/
│   ├── web/        → Panel web para cobranzas (Vercel)
│   └── backend/    → API en Python + Postgres (Oracle Cloud o VPS)
├── ml/             → Datos, notebooks y modelo de riesgo (Python)
│   ├── data/       → Data del reto (IGNORADA por git)
│   ├── notebooks/  → Notebook reproducible
│   └── src/        → Código reutilizable (carga de datos, features, modelo)
└── docs/
    └── ideas/      → Plantillas de design thinking de cada integrante
```

Cada carpeta tiene su propio `README.md`.

## Stack

| Capa      | Tecnología                         | Estado        |
|-----------|------------------------------------|---------------|
| Diseño    | Figma                              | Definido      |
| Web       | Por definir · deploy en **Vercel** | Por definir   |
| Backend   | **Python · FastAPI · psycopg 3**   | Hecho         |
| Base de datos | **PostgreSQL 15** (Docker en local) | Hecho     |
| Infra backend | Oracle Cloud o un VPS disponible | Por definir |
| ML        | Python · pandas · (modelo por definir) | En curso  |

## ⚠️ Datos: lee esto antes de empezar

La data es **real y de la empresa**. Tenemos permiso para usarla en el reto, pero **no se sube al repo**
por seguridad: `ml/data/` está en el `.gitignore`.

**Si te falta la data:** descárgala del **ZIP oficial del reto** y colócala en `ml/data/`
(ver [`ml/data/README.md`](ml/data/README.md)).

- No subas CSV/Excel con datos reales, ni capturas con datos de clientes.
- Limpia las salidas de los notebooks antes de hacer commit (pueden mostrar filas reales).
- Secretos en `.env` (nunca se sube). Comparte un `.env.example` sin valores.

## Reglas del equipo

- Trabajar cada uno en su carpeta para no pisarnos.
- Ramas por funcionalidad (`feat/web-alertas`, `feat/ml-features`, …) y PR hacia `main`.
