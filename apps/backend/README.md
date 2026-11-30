# apps/backend — API

API en **Python (FastAPI + psycopg 3)** sobre **PostgreSQL**. Sirve al panel web la lista de
alertas semanales y la ficha por contrato. Deploy en Oracle Cloud o en un VPS.

## Flujo: del modelo al usuario

```
 ml/ (equipo de ML)                 PostgreSQL                         API (este proyecto)              Web (panel)
 ───────────────────               ───────────────────               ─────────────────────            ─────────────
 1. Cada semana, al corte:   ──►   risk.model_runs                                                     
    features + predicción          risk.feature_snapshots                                              
    (L4: pagos + movilidad)        risk.predictions                                                    
 2. Agente (L5) explica      ──►   risk.agent_investigations                                           
                                          │                                                            
                                          ▼                                                            
                                   cobranza.alertas (vista)  ──►   3. Aplica reglas Lego (Y4)   ──►   Lista de alertas
                                   + estado_senal (Leo)            de la política activa:             (Renzo)
                                                                   puntaje → rank → priorizada
                                                                                                ◄──   4. Gestor ajusta reglas
                                   risk.policy_versions      ◄──   guarda versión nueva                (supervisor)
                                                                                                ◄──   5. Abre la ficha y registra:
                                   cobranza.gestiones        ◄──   valida y guarda                     contacto, acuerdo +
                                   cobranza.acuerdos                                                   seguimiento (Sarai),
                                   cobranza.soportes_tecnicos                                          soporte técnico (Yhoy)
```

1. **El modelo escribe, la API lee.** El equipo de ML corre su pipeline y escribe en `risk` (ver
   el [contrato con el modelo](db/README.md#contrato-con-el-modelo-lo-que-debe-escribir-el-equipo-de-ml)).
   La API nunca ejecuta el modelo. Mientras no haya modelo, `db/seeds/001_demo.sql` ocupa su lugar.
2. **La explicación es opcional.** Si existe `agent_investigations`, la ficha muestra la explicación
   y la acción recomendada; si no, solo el motivo del modelo (`feature_contributions`).
3. **Las reglas Lego reordenan sin volver a correr el modelo.** `puntaje = probabilidad del modelo
   + ajustes de las reglas que cumple`; las reglas con `excluir` sacan el contrato de la lista. El
   cupo de priorizadas es `prioritization_ratio × contratos`. Cada alerta dice qué reglas le aplicaron.
4. **Cambiar reglas crea una versión nueva** de la política y deja historial de quién y cuándo.
   Antes de guardar se puede previsualizar con `POST /alertas/simular`.
5. **Lo que registra el gestor** vuelve a la lista: última gestión, próximo seguimiento y soporte abierto.

## Estructura del código

Modular por funcionalidad, con las mismas capas dentro de cada módulo:

```
app/
├── main.py              → arma la app y traduce los errores de negocio a HTTP
├── core/                → transversal: config, conexión (una transacción por petición), seguridad, errores
└── modulos/
    ├── auth/            → login, sesiones, usuario actual y roles (deps.py lo usan los demás módulos)
    ├── alertas/         → lista semanal priorizada, cortes, simulación y ficha por contrato
    ├── gestiones/       → contacto, acuerdo + seguimiento (Sarai), soporte técnico (Yhoy), agenda
    └── politicas/       → reglas Lego (Y4): motor (reglas.py) y versiones
        ├── router.py    → solo HTTP: recibe, llama al servicio, responde
        ├── schemas.py   → modelos de entrada y de respuesta (los ve Swagger)
        ├── servicio.py  → reglas de negocio; no sabe de HTTP (lanza errores de core/errores.py)
        └── repo.py      → todo el SQL, una función por consulta
```

Regla de dependencias: `router → servicio → repo`. Un módulo puede leer el `repo` de otro
(p. ej. alertas lee gestiones para la ficha), pero nunca su `router`.

## Endpoints

Documentación interactiva en **`/docs`** (Swagger). Todo, salvo `/auth/login`, `/auth/refresh` y
`/salud`, requiere `Authorization: Bearer <access_token>`.

| Método | Ruta | Para qué | Rol |
|--------|------|----------|-----|
| POST | `/auth/login` | `{email, password}` → access token (15 min) + cookie de refresh | — |
| POST | `/auth/refresh` | Nuevo access token con la cookie (rota el refresh) | — |
| POST | `/auth/logout` | Cierra la sesión | — |
| GET | `/auth/me` | Usuario actual | todos |
| GET | `/cortes` | Semanas disponibles (última corrida de cada corte) | todos |
| GET | `/alertas` | Lista priorizada. Filtros: `run_id`, `solo_priorizadas`, `estado_senal`, `buscar`, `limite`, `offset` | todos |
| POST | `/alertas/simular` | Vista previa de reglas: quién entra y quién sale | todos |
| GET | `/contratos/{client_code}` | Ficha: alerta, motivo, explicación, historial, cuotas, gestiones | todos |
| POST | `/gestiones` | Registrar contacto; con `acuerdo` (si resultado = `acuerdo`) o `soporte` (si `averia_confirmada`) | todos |
| PATCH | `/acuerdos/{id}` | Cambiar estado, seguimiento o detalle | analista (los suyos), supervisor, admin |
| PATCH | `/soportes/{id}` | Cambiar estado del soporte técnico | analista (los suyos), supervisor, admin |
| GET | `/seguimientos` | Agenda de acuerdos pendientes (`desde`, `hasta`) | analista ve los suyos |
| GET | `/politicas/piezas` | Catálogo de campos, operadores y valores para armar reglas | todos |
| GET | `/politicas/{nombre}` | Política activa (`cobranza-semanal`) | todos |
| GET | `/politicas/{nombre}/versiones` | Historial de versiones | todos |
| POST | `/politicas/{nombre}` | Guardar reglas como versión nueva activa | supervisor, admin |

Formato de una regla Lego:

```json
{ "nombre": "Sin señal no es abandono", "campo": "estado_senal", "op": "eq", "valor": "sin_senal", "ajuste": -0.15 }
{ "nombre": "Ya tiene soporte técnico", "campo": "soporte_estado", "op": "in", "valor": ["solicitado", "en_atencion"], "excluir": true }
```

## Cómo correr

Requiere Python 3.12 y una base con las migraciones aplicadas (ver [`db/`](db/README.md)).

```bash
cd apps/backend
python -m venv .venv
.venv/Scripts/activate            # Windows · en Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env              # completar DATABASE_URL y JWT_SECRET
docker compose up -d              # opcional: Postgres local con migraciones + seed de demo
uvicorn app.main:app --reload     # http://localhost:8000/docs
```

## Usuarios

No hay registro público: las cuentas se crean por consola. Las contraseñas se generan y se
muestran **una sola vez**; nunca van al repo.

```bash
python -m scripts.usuarios demo                                   # claves para los 3 usuarios del seed
python -m scripts.usuarios crear --email ana@empresa.pe --nombre "Ana Pérez" --rol analista
python -m scripts.usuarios clave --email ana@empresa.pe           # nueva clave, desbloquea y cierra sesiones
python -m scripts.usuarios desactivar --email ana@empresa.pe
```

| Rol | Puede |
|-----|-------|
| `admin` | Todo |
| `supervisor` | Ver todo, editar gestiones de cualquiera y cambiar las reglas Lego |
| `analista` | Ver alertas, registrar gestiones y editar las suyas |

## Configuración

Variables en `.env` (no se sube); plantilla en [`.env.example`](.env.example). En producción:
`COOKIE_SECURE=true` (HTTPS) y `CORS_ORIGINS` con el dominio de Vercel.
