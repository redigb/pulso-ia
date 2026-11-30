# apps/backend — API

API en **Python** con base de datos **PostgreSQL**. Deploy en **Oracle Cloud** o en un VPS disponible.

## Responsabilidad

- Servir al panel web las alertas por fecha de corte (riesgo, motivo, acción).
- Leer las predicciones que genera `ml/` (el modelo se entrena en `ml/`, no aquí).

## Stack

- Lenguaje: Python
- Framework: por definir
- BD: PostgreSQL

## Base de datos

Esquema, seed de demo y contrato con el modelo en [`db/`](db/README.md): auth (`public`), modelo
(`risk`) y cobranza (`cobranza`). Base local: `docker compose up -d` desde esta carpeta.

## Configuración

Variables en `.env` (no se sube). Cuando exista, documentar las claves en `.env.example`.

## Cómo correr

Por definir.
