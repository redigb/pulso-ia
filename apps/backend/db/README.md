# apps/backend/db — Base de datos (PostgreSQL)

PostgreSQL 14+. El prototipo es **una lista de alertas y una ficha por contrato**, y la base se
divide en tres módulos (un schema cada uno):

| Migración | Schema | Módulo | Aporte del equipo |
|-----------|--------|--------|-------------------|
| `001_usuarios_y_login.sql` | `public` | Usuarios, roles y sesiones | Login del panel |
| `005_invitaciones.sql` | `public` | Enlaces de activación y restablecimiento | Alta de usuarios desde el panel |
| `006_actividad_y_accesos.sql` | `public` | Última actividad e IP; historial de inicios de sesión | Control de usuarios (admin) |
| `007_cierre_de_sesiones.sql` | `public` | `usuarios.sesiones_cerradas_en`: corta al instante los access tokens ya emitidos | Control de usuarios (admin) |
| `008_ficha_web.sql` | `risk`, `cobranza` | Ficha operativa del contrato (tipo, turnos, alias, cuota, meta km), borrador de WhatsApp del agente, tipo de falla en soporte y `web_aprobaciones` (firma del analista, **solo inserción**) | Panel web (`/web/contract-alerts`) · ningún mensaje sin firma humana |
| `009_prediccion_por_cuota.sql` | `risk` | `installment_predictions`: probabilidad de atraso por cuota de cada corrida (Entregable 2, regla del 30/11; solo las 702 de la plantilla) | Modelo → `GET /alertas/cuotas` y `predicciones_cuota.csv` |
| `010_estado_cartera.sql` | `cobranza` | `alertas.estado_cartera` (`al_dia` / `en_mora`, regla oficial de mora al corte), usable como pieza Lego | Policy Lab: excluir a los ya en gestión |
| `002_risk.sql` | `risk` | Contratos, cuotas, GPS, features, modelo, predicciones, agente | Modelo híbrido pagos + movilidad (L4) · Reglas Lego en `policy_versions.rules` (Y4) · Agente que explica (L5) |
| `003_cobranza.sql` | `cobranza` | Gestiones, acuerdos, soporte técnico y la vista `alertas` | Alerta semanal priorizada (Renzo) · Acuerdo + fecha de seguimiento (Sarai) · Señal GPS vs caída real (Leo) · Apoyo técnico por avería (Yhoy) |

```
db/
├── migrations/      → esquema (001 auth · 002 risk · 003 cobranza · 004 zona diurna · 005 invitaciones · 006 actividad · 007 cierre de sesiones · 008 ficha web · 009 predicción por cuota · 010 estado de cartera), en orden numérico
├── seeds/
│   ├── 001_demo.sql → datos FICTICIOS para desarrollar sin el modelo (no correr en producción)
│   ├── 002_demo_gps.sql → GPS ficticio (zonas e indicadores) para la ficha y el mapa
│   └── 003_demo_web.sql → los 12 contratos SINTÉTICOS del panel (mockContracts.ts), corrida S48
└── docker-init.sh   → lo usa docker-compose para aplicar migraciones + seed
```

Las migraciones no se editan una vez compartidas: un cambio es un archivo nuevo (`008_...sql`).
Cada una es una transacción: si falla, no deja nada a medias. Volver a correrla da error (no
duplica nada).

## Levantar la base

**Con Docker** (desde `apps/backend/`):

```bash
docker compose up -d     # Postgres 15 en 127.0.0.1:5433 con migraciones + seed de demo
docker compose down -v   # borrar todo y empezar de cero
```

`DATABASE_URL=postgresql://millennium:millennium@127.0.0.1:5433/millennium`. Para no cargar el
seed, `SEED_DEMO: "0"` en `docker-compose.yml`.

**Con un Postgres propio** (14+), en una base vacía:

```bash
for f in apps/backend/db/migrations/*.sql apps/backend/db/seeds/*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

## Contrato con el modelo (lo que debe escribir el equipo de ML)

El backend **solo lee** estas tablas de `risk` y no depende de cómo se entrena el modelo. El seed
de demo escribe exactamente estas filas; con datos reales se usa una base sin el seed.

| Tabla | Una fila por | Campos que usa el panel |
|-------|--------------|-------------------------|
| `contracts` | contrato | `client_code`, `vehicle_code`, `in_prediction_template` |
| `model_versions` | modelo entrenado | `artifact_uri` (dónde están los pesos), `status` |
| `policy_versions` | versión de la política | La v1 la carga el ML; las siguientes las crea el panel (reglas Lego). Solo una activa por `policy_name`. |
| `model_runs` | corrida semanal | `run_type = 'inference'`, `run_status = 'success'` al terminar, `cutoff_at` |
| `feature_snapshots` | contrato × corte | `gps_coverage_7d`, `distance_ratio_7d_28d` (alimentan `estado_senal`) |
| `predictions` | contrato × corrida | `final_probability`, `risk_rank` (1 = más riesgo), `is_prioritized`, `risk_level`, `feature_contributions`; opcional `financial_probability`, `mobility_probability`, `evidence_quality` |
| `agent_investigations` *(opcional)* | predicción explicada | `investigation_status = 'completed'`, `evidence_summary`, `recommendation`, `uncertainty_summary` |

Formatos JSON acordados:

```jsonc
// predictions.feature_contributions: variable → aporte al riesgo (positivo = sube el riesgo)
{ "late_ratio": 0.21, "distance_ratio_7d_28d": 0.15, "open_installments": 0.05 }

// agent_investigations.recommendation
{ "accion": "Llamar y ofrecer un acuerdo de pago parcial", "canal": "llamada", "prioridad": "alta" }
```

`cutoff_at` es un **límite exclusivo** a medianoche de Lima: el corte del domingo 1 nov se guarda
como `2026-11-02 00:00 America/Lima`.

Las tablas de GPS crudo, `gps_daily`, `mobility_profiles`, `training_labels` y `model_metrics` son
internas del ML: el backend no las usa.

## Módulo cobranza

```
risk.contracts 1 ── * gestiones 1 ── 0..1 acuerdos
                         │
                         └──────── 0..1 soportes_tecnicos
```

| Objeto | Para qué |
|--------|----------|
| `gestiones` | Cada contacto que registra el gestor desde la ficha: canal, resultado (`acuerdo`, `averia_confirmada`, …) y comentario. |
| `acuerdos` | Lo pactado (tipo, monto, fecha de compromiso) y la **fecha de seguimiento**; estado `pendiente/cumplido/incumplido/cancelado`. |
| `soportes_tecnicos` | Se crea cuando el cliente confirma una avería; estado `solicitado/en_atencion/resuelto/descartado`. |
| vista `alertas` | Lo que lista el panel, filtrado por `run_id` y ordenado por `risk_rank`: probabilidades, `estado_senal` (`normal`, `sin_senal`, `caida_actividad`, `sin_datos`), explicación y recomendación del agente, última gestión y próximo seguimiento. |

`estado_senal` usa umbrales **provisionales**: cobertura GPS de 7 días < 0.5 → `sin_senal`;
distancia 7d/28d < 0.6 → `caida_actividad`. El equipo de ML debe confirmarlos.

## Módulo auth: tablas

```
roles 1 ──── * usuarios 1 ──── * sesiones
                    1
                    └──── * invitaciones
```

| Tabla | Para qué |
|-------|----------|
| `roles` | Catálogo fijo: `admin`, `supervisor`, `analista`. |
| `usuarios` | Personal de cobranzas que usa el panel. Email único en minúsculas, contraseña como hash **argon2id**, `activo` para dar de baja sin borrar, contador de intentos y bloqueo temporal. |
| `sesiones` | Un refresh token por fila (solo su hash SHA-256), con expiración y revocación. Permite cerrar sesión y cerrar todas las sesiones de un usuario. |
| `actividad_usuarios` | Última petición e IP de cada usuario (se escribe como máximo 1 vez por minuto o si cambia la IP). Con esto se sabe quién está en línea. |
| `accesos` | Un registro por intento de inicio de sesión de una cuenta existente: `exitoso`, `activacion`, `clave_incorrecta`, `bloqueado` o `inactivo`, con IP y navegador. |
| `invitaciones` | Enlace de un solo uso para elegir la clave (`activacion` o `restablecer`). Solo su hash SHA-256; vence en 48 h; como máximo uno pendiente por usuario. |

| Rol | Puede |
|-----|-------|
| `admin` | Crear, editar y desactivar usuarios; todo lo demás. |
| `supervisor` | Ver todas las alertas y las gestiones del equipo. |
| `analista` | Ver alertas y registrar sus propias gestiones. |

## Flujo de login

No hay registro público: es una herramienta interna, así que un `admin` crea las cuentas.

**Alta y restablecimiento por invitación** (nadie, ni el admin, conoce la clave del usuario):

1. El admin crea la cuenta en el panel (`POST /usuarios`): queda **pendiente**, con
   `password_hash = '!pendiente'` (no es un hash argon2 válido, así que no puede iniciar sesión).
2. La API devuelve un token de un solo uso **una vez**. La web arma el enlace
   `<web>/activar#<token>` (en el fragmento `#`, que no viaja a ningún servidor ni queda en logs) y
   el admin se lo pasa al usuario.
3. El usuario abre el enlace: `POST /auth/invitacion` muestra su nombre y email, y
   `POST /auth/activar` guarda la clave que elige (mínimo 10 caracteres, sin su email) y deja la
   sesión iniciada.
4. **Restablecer** (`POST /usuarios/{id}/restablecer`): anula la clave actual, cierra sus sesiones y
   emite un enlace nuevo. Cada enlace nuevo anula el anterior.
5. La consola (`python -m scripts.usuarios crear …`) queda solo para el **primer admin** y emergencias.

1. **`POST /auth/login`** con `{ email, password }`.
   - El email se pasa a minúsculas y se busca el usuario.
   - Si no existe, está inactivo, está bloqueado (`bloqueado_hasta > now()`) o la contraseña no
     coincide → `401` con el mismo mensaje genérico ("Credenciales inválidas"), para no revelar qué
     falló.
   - Contraseña incorrecta → `intentos_fallidos + 1`; al llegar a **5**, `bloqueado_hasta = now() + 15 min`.
   - Login correcto → `intentos_fallidos = 0`, `bloqueado_hasta = NULL`, `ultimo_login = now()`, y se emiten:
     - **Access token** (JWT, 15 min) con `sub` = id del usuario y `rol`. Va en el cuerpo de la respuesta.
     - **Refresh token** (aleatorio, 32 bytes, 7 días). Se guarda su hash en `sesiones` y se envía al
       navegador como cookie `httpOnly`, `Secure`, `SameSite=None` (la web está en Vercel y la API en
       otro dominio).
2. **Peticiones a la API**: header `Authorization: Bearer <access token>`. El backend valida firma y
   expiración, y revisa el rol para cada endpoint.
3. **`POST /auth/refresh`**: cuando vence el access token. Se busca la sesión por el hash de la cookie;
   si está vigente, se **revoca** y se crea una nueva (rotación) con un access token nuevo.
4. **`POST /auth/logout`**: revoca la sesión actual y borra la cookie.
5. **Desactivar un usuario**: `activo = false`, se revocan todas sus sesiones y se anula su enlace pendiente.
   **Cerrar sesiones** (también al desactivar o restablecer): además de revocar los refresh tokens se fija
   `sesiones_cerradas_en`, y la API rechaza todo access token emitido antes (claim `ems`, en ms). El corte
   es inmediato, aunque el usuario esté en línea con un token de 15 min aún vigente.
   Un admin no puede desactivarse ni quitarse el rol a sí mismo: siempre queda al menos un admin.

## Variables de entorno (para `.env.example`)

| Clave | Ejemplo |
|-------|---------|
| `DATABASE_URL` | `postgresql://usuario:clave@host:5432/millennium` |
| `JWT_SECRET` | cadena aleatoria larga (no se sube) |
| `JWT_ACCESS_MINUTOS` | `15` |
| `REFRESH_DIAS` | `7` |

## Pendiente

- "Olvidé mi contraseña" sin pasar por el admin: requiere un servicio de correo.
- En producción: SSO con la cuenta corporativa de Millennium (Microsoft Entra o Google Workspace).
