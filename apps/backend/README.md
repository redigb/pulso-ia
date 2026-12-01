# apps/backend — API de Pulso IA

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
    ├── politicas/       → reglas Lego (Y4): motor (reglas.py) y versiones
    └── usuarios/        → administración de cuentas por invitación (solo admin)
        ├── router.py    → solo HTTP: recibe, llama al servicio, responde
        ├── schemas.py   → modelos de entrada y de respuesta (los ve Swagger)
        ├── servicio.py  → reglas de negocio; no sabe de HTTP (lanza errores de core/errores.py)
        └── repo.py      → todo el SQL, una función por consulta
```

Regla de dependencias: `router → servicio → repo`. Un módulo puede leer el `repo` de otro
(p. ej. alertas lee gestiones para la ficha), pero nunca su `router`.

## Endpoints

Documentación interactiva en **`/docs`** (Swagger). Todo, salvo `/auth/login`, `/auth/refresh`,
`/auth/invitacion`, `/auth/activar`, `/salud` y `/publico/resumen`, requiere `Authorization: Bearer <access_token>`.

| Método | Ruta | Para qué | Rol |
|--------|------|----------|-----|
| GET | `/publico/resumen` | Cifras agregadas de la corrida vigente para la landing (contratos, priorizados, niveles de riesgo, señal, zonas). Sin códigos, placas ni coordenadas; cacheado 5 min | — |
| POST | `/auth/login` | `{email, password}` → access token (15 min) + cookie de refresh | — |
| POST | `/auth/refresh` | Nuevo access token con la cookie (rota el refresh) | — |
| POST | `/auth/logout` | Cierra la sesión | — |
| POST | `/auth/invitacion` | `{token}` → nombre, email y tipo del enlace (para la pantalla de activación) | — |
| POST | `/auth/activar` | `{token, password}` → elige la clave con el enlace y deja la sesión iniciada | — |
| GET | `/auth/me` | Usuario actual | todos |
| GET | `/cortes` | Semanas disponibles (última corrida de cada corte) | todos |
| GET | `/alertas` | Lista priorizada. Filtros: `run_id`, `solo_priorizadas`, `estado_senal`, `zona_id`, `buscar`, `limite`, `offset` | todos |
| GET | `/alertas/zonas` | Mapa: un círculo por zona diurna (~11 km) con contratos y priorizadas; zonas con < 5 contratos van a `otras_zonas` | todos |
| POST | `/alertas/simular` | Vista previa de reglas: quién entra y quién sale | todos |
| GET | `/contratos/{client_code}` | Ficha: alerta, motivo, explicación, historial, cuotas, gestiones e indicadores GPS de 28 días (sin ubicación) | todos |
| POST | `/gestiones` | Registrar contacto; con `acuerdo` (si resultado = `acuerdo`) o `soporte` (si `averia_confirmada`) | todos |
| PATCH | `/acuerdos/{id}` | Cambiar estado, seguimiento o detalle | analista (los suyos), supervisor, admin |
| PATCH | `/soportes/{id}` | Cambiar estado del soporte técnico | analista (los suyos), supervisor, admin |
| GET | `/seguimientos` | Agenda de acuerdos pendientes (`desde`, `hasta`) | analista ve los suyos |
| GET | `/politicas/piezas` | Catálogo de campos, operadores y valores para armar reglas | todos |
| GET | `/politicas/{nombre}` | Política activa (`cobranza-semanal`) | todos |
| GET | `/politicas/{nombre}/versiones` | Historial de versiones | todos |
| POST | `/politicas/{nombre}` | Guardar reglas como versión nueva activa | supervisor, admin |
| GET | `/usuarios` | Cuentas con estado (`activo`, `pendiente`, `bloqueado`, `desactivado`), **en línea**, última actividad y última IP | admin |
| GET | `/usuarios/{id}/accesos` | Historial de inicios de sesión (exitosos y fallidos) con IP y navegador | admin |
| POST | `/usuarios` | `{email, nombre, rol}` → crea la cuenta pendiente + token de activación (una sola vez) | admin |
| PATCH | `/usuarios/{id}` | Cambiar `nombre`, `rol` o `activo` (desactivar cierra sus sesiones) | admin |
| POST | `/usuarios/{id}/restablecer` | Anula la clave, cierra sesiones y devuelve un enlace nuevo | admin |
| POST | `/usuarios/{id}/cerrar-sesiones` | Lo saca de todos sus dispositivos **al instante**, sin darlo de baja | admin |
| POST | `/usuarios/{id}/desbloquear` | Quita el bloqueo por 5 claves incorrectas sin esperar 15 min | admin |
| GET | `/web/contract-alerts` | **Panel web:** la corrida (`run_id`, por defecto la vigente) como `ContractAlert[]` en camelCase, idéntico a `apps/web/data/mockContracts.ts` | todos |
| GET | `/web/contract-alerts/{client_code}` | Un `ContractAlert` | todos |
| POST | `/web/contract-alerts/{client_code}/aprobar` | `{mensaje, runId?}` → **firma del analista**: SHA-256 del texto exacto en `cobranza.web_aprobaciones` (solo inserción) + gestión por WhatsApp. 409 si ya se firmó ese texto | todos |
| POST | `/web/contract-alerts/{client_code}/acuerdo` | `Agreement` del panel (`amount`, `promiseDate`, `followUpDate`, `note`) → gestión con acuerdo; devuelve el `ContractAlert` | todos |
| POST | `/web/contract-alerts/{client_code}/soporte-tecnico` | `TechSupport` del panel; exige `driverConfirmed: true` (regla de `/gestiones`) | todos |

El módulo `web/` es solo un **adaptador**: no recalcula el riesgo (el panel lo hace en vivo con
`apps/web/lib/risk.ts`). Traduce la lista priorizada, el GPS diario (6 semanas hasta el corte, nunca
después), las cuotas y las gestiones a la forma de `ContractAlert`. Los contratos sin ficha operativa
(columnas de la migración 008 en NULL, p. ej. los cargados del Excel) salen con valores por defecto
(`vehicleType: "Auto"`, `shiftLabel: "Sin dato"`, alias `Contrato CLI…`, meta = km promedio).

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

## Pruebas y deploy

```bash
python -m scripts.migrar --seed-demo     # base de prueba VACÍA (DATABASE_URL) con migraciones + demo
python -m tests                          # 142 comprobaciones de punta a punta (4 suites)
```

Cada push a `main` que toque `apps/backend` corre las pruebas en GitHub Actions, construye la imagen
y la despliega en el VPS. Guía completa en [`deploy/README.md`](deploy/README.md).

## Datos reales del reto (GPS y cuotas)

Confidenciales: solo para el equipo y solo para el reto. El token va en `.env` como
`MILLENNIUM_API_KEY` y nunca se sube. Se usan las dependencias de `requirements-ingesta.txt`.

```bash
python -m scripts.descargar_gps                    # API de Millennium → ml/data/raw/gps (4–31 oct, retoma sola)
python -m scripts.cargar_datos contratos           # Excel → risk.contracts + risk.installments
python -m scripts.cargar_datos gps                 # archivos → risk.gps_daily + risk.gps_events
```

- El token solo da datos del **1 sep al 31 oct (hora de Lima)**; el 1 nov responde `invalid_range`.
- Cada petición es una unidad × un día (~4 MB, ~6 s). El cuello de botella es el servidor, no el
  límite de 240/min: las 4 semanas tardan unas 4 h con 20 en paralelo.
- **Privacidad:** los datos prohíben reconstruir domicilios o rutinas. No se guardan coordenadas,
  direcciones ni nombres; de la ubicación solo queda la **zona diurna** (celda de ~11 km más
  frecuente entre 06:00 y 20:00), y la API oculta las zonas con menos de 5 contratos.
- Conviene cargar los datos reales en una base aparte (p. ej. `millennium_real`) para no
  mezclarlos con el seed de demo.

## Usuarios

No hay registro público. El **admin** gestiona las cuentas desde el panel **por invitación**:
crea la cuenta y recibe un enlace de un solo uso (vence en 48 h) para pasárselo al usuario, que
elige su propia clave. Nadie más la conoce. Detalle en [`db/README.md`](db/README.md#flujo-de-login).

**Control:** el admin ve quién está **en línea** (alguna petición en los últimos 5 min), su última
actividad e IP, y el historial de inicios de sesión, incluidos los fallidos. No se registra qué
contratos consulta cada uno. En producción, detrás de Caddy, uvicorn debe correr con
`--proxy-headers --forwarded-allow-ips=<ip del proxy>`; si no, todas las IPs serán la del proxy.

La consola queda **solo para el primer admin** (al desplegar) y para emergencias. Las claves se
generan y se muestran **una sola vez**; nunca van al repo.

```bash
python -m scripts.usuarios crear --email admin@empresa.pe --nombre "Admin" --rol admin   # primer admin
python -m scripts.usuarios demo                                   # claves para los 3 usuarios del seed
python -m scripts.usuarios clave --email ana@empresa.pe           # nueva clave, desbloquea y cierra sesiones
python -m scripts.usuarios desactivar --email ana@empresa.pe
```

| Rol | Puede |
|-----|-------|
| `admin` | Todo, y administrar usuarios (crear, cambiar rol, desactivar, restablecer clave) |
| `supervisor` | Ver todo, editar gestiones de cualquiera y cambiar las reglas Lego |
| `analista` | Ver alertas, registrar gestiones y editar las suyas |

## Login desde la web

Dos tokens:

| Token | Dónde vive en la web | Uso | Dura |
|-------|----------------------|-----|------|
| Access token (JWT) | En **memoria** (estado de la app), nunca en `localStorage` | Header `Authorization: Bearer …` en cada petición | 15 min |
| Refresh token | Cookie **httpOnly** que pone la API; la web no la lee | `POST /auth/refresh` para pedir otro access token | 7 días |

1. `POST /auth/login` con `credentials: "include"` → `{access_token, usuario}` + la cookie.
2. Cada petición lleva `Authorization: Bearer <access_token>`.
3. Ante un `401`, o al recargar la página: `POST /auth/refresh` con `credentials: "include"` →
   nuevo `{access_token, usuario}`; se repite la petición. Si el refresh da `401`, ir al login.
4. `POST /auth/logout` con `credentials: "include"`.

**Producción: la API detrás de un rewrite de Vercel.** Si la web (`*.vercel.app`) llamara
directo al VPS, la cookie sería de un dominio ajeno y Safari la bloquea. Con un rewrite, para el
navegador todo es el mismo sitio y no hace falta CORS:

```json
// apps/web/vercel.json
{ "rewrites": [{ "source": "/api/:path*", "destination": "https://<dominio-del-vps>/:path*" }] }
```

y en el `.env` del VPS: `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`, `COOKIE_PATH=/api/auth`.
En local, la web y la API deben usar el mismo host (`localhost:3000` → `localhost:8000`; no
mezclar `localhost` con `127.0.0.1`, son sitios distintos para la cookie).

## Configuración

Variables en `.env` (no se sube); plantilla en [`.env.example`](.env.example). En producción:
`COOKIE_SECURE=true` (HTTPS), `DOCS_HABILITADOS=false` y `CORS_ORIGINS` con el dominio de Vercel
(`*` no se acepta).

## Protección contra fugas de datos

| Dónde | Qué se hace |
|-------|-------------|
| Respuestas | Todas llevan `Cache-Control: no-store`, `nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer`: ni el navegador ni un proxy guardan datos de clientes |
| Errores | `422` sin el valor enviado (no rebota claves ni tokens); `500` solo dice "Error interno" y el detalle queda en el log del servidor; login con un único mensaje y el mismo tiempo de respuesta |
| Tokens | Nunca en la URL: van en el cuerpo, en una cookie httpOnly o en el `#` del enlace de activación. En la BD solo su hash |
| Ubicación | Sin coordenadas en la BD: solo la zona diurna (~11 km). Zonas con < 5 contratos ocultas en lista, ficha, mapa y filtro; las reglas Lego no pueden usar la zona. `risk.gps_positions` (del esquema del modelo) debe quedar **vacía** |
| Repo | `.env`, `ml/data/` (Excel, GPS) y `.venv` ignorados; el token de Millennium nunca estuvo en el historial de git |
| Base | Postgres solo en `127.0.0.1` en local |
