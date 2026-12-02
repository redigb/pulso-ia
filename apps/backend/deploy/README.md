# Deploy del backend (VPS Oracle + GitHub Actions)

```
push a main ──► GitHub Actions ───────────────────────────────────► VPS Oracle (Ubuntu + Docker)
                1. pruebas: Postgres de CI, migraciones,           ~/pulso-ia/
                   104 comprobaciones con el usuario mínimo          ├── .env  (secretos: SOLO aquí)
                2. imagen: amd64 + arm64 → ghcr.io/…/pulso-ia-api   ├── docker-compose.prod.yml ┐ los copia
                3. desplegar: scp → ssh → pull → up                 ├── Caddyfile               │ el workflow
                   → verifica https://<dominio>/salud               └── respaldar.sh            ┘

Navegador ─► Vercel (web; rewrite /api/*) ─► Caddy :443 (HTTPS) ─► api:8000 ─► db:5432
                                             único expuesto        red interna, sin puertos
```

- Un PR solo corre las pruebas; el deploy ocurre al llegar a `main`. Si una prueba falla, no se
  construye ni se despliega nada.
- Cada deploy aplica **solo las migraciones nuevas** y deja la API con un usuario de base que
  **no puede borrar ni cambiar el esquema**. La API nunca recibe la clave del admin de la base.
- Contenedor de la API sin root y de solo lectura; cuerpos de más de 1 MB se rechazan en Caddy.

## Puesta en marcha (una sola vez)

### 1. VPS: liberar 80/443 y revisar el firewall

```bash
sudo ss -tlnp | grep -E ':(80|443) '     # debe salir vacío; si hay algo (un Caddy viejo), detenerlo
```

En Oracle hay **dos** firewalls y ambos deben dejar pasar 80 y 443:

- **Security List** de la VCN (consola de Oracle → Networking → la VCN → Security Lists →
  Ingress: `0.0.0.0/0` TCP 80 y 443).
- **iptables** del Ubuntu de Oracle (viene cerrado por defecto):

```bash
sudo iptables -I INPUT 5 -p tcp -m multiport --dports 80,443 -m state --state NEW -j ACCEPT
sudo netfilter-persistent save
```

### 2. VPS: carpeta y `.env` con claves generadas

```bash
mkdir -p ~/pulso-ia && cd ~/pulso-ia
cat > .env <<EOF
DOMINIO_API=api.147-224-236-134.sslip.io
DB_ADMIN_PASSWORD=$(openssl rand -hex 32)
API_DB_PASSWORD=$(openssl rand -hex 32)
JWT_SECRET=$(openssl rand -hex 32)
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
COOKIE_PATH=/api/auth
CORS_ORIGINS=https://pulso-ia.vercel.app
DOCS_HABILITADOS=false
EOF
chmod 600 .env
```

Nadie necesita ver esas claves: quedan solo en el servidor. `CORS_ORIGINS` se corrige cuando
exista la web en Vercel.

### 3. Clave SSH solo para deploy (en tu PC)

```bash
ssh-keygen -t ed25519 -f pulso-deploy -N "" -C "github-actions-pulso"
cat pulso-deploy.pub        # pegarla en el VPS al final de ~/.ssh/authorized_keys
ssh-keyscan -t ed25519 147.224.236.134      # → secret VPS_KNOWN_HOSTS
```

### 4. Secrets en GitHub (Settings → Secrets and variables → Actions)

| Secret | Valor |
|--------|-------|
| `VPS_HOST` | `147.224.236.134` |
| `VPS_USER` | `ubuntu` |
| `VPS_SSH_KEY` | contenido de `pulso-deploy` (la privada). Luego bórrala de tu PC |
| `VPS_KNOWN_HOSTS` | salida de `ssh-keyscan` |

Crear también el environment **`produccion`** (Settings → Environments); ahí se puede exigir
aprobación manual antes de cada deploy.

### 5. Primer deploy y primer admin

Merge a `main` (o Actions → backend → *Run workflow*). Al terminar, en el VPS:

```bash
cd ~/pulso-ia
docker compose -f docker-compose.prod.yml exec api python -m scripts.usuarios crear \
    --email admin@pulso.ia --nombre "Admin" --rol admin       # la clave se muestra UNA vez
(crontab -l 2>/dev/null; echo "30 3 * * * $HOME/pulso-ia/respaldar.sh") | crontab -
```

Comprobar desde cualquier lado: `curl https://api.147-224-236-134.sslip.io/salud` → `{"ok":true}`.

## Operación (en `~/pulso-ia`)

| Qué | Comando |
|-----|---------|
| Estado | `docker compose -f docker-compose.prod.yml ps` |
| Logs | `docker compose -f docker-compose.prod.yml logs -f --tail 100 api` |
| Volver a una versión anterior | `API_IMAGE=ghcr.io/redigb/pulso-ia-api:<sha> docker compose -f docker-compose.prod.yml up -d api` |
| Datos de demo (plan B si no hay modelo) | `docker compose -f docker-compose.prod.yml run --rm migrar python -m scripts.migrar --seed-demo` |
| Respaldo manual | `./respaldar.sh` |
| Importar una corrida del modelo (queda vigente) | `docker compose -f docker-compose.prod.yml run --rm -v ./corrida_panel.json:/tmp/c.json:ro migrar python -m scripts.importar_corrida /tmp/c.json` |

### Cargar los datos reales del reto (una vez)

La data confidencial no va en la imagen ni en el repo. Se arma en tu PC desde la base local
`millennium_real` (contratos, cuotas y GPS **ya agregado**: sin coordenadas, solo indicadores
diarios y la zona de ~11 km) y se envía por SSH directo a la base del servidor:

```bash
# En tu PC (apps/backend), con la base local arriba:
docker compose exec -T db pg_dump -U millennium -d millennium_real --data-only --no-owner --no-privileges \
  -t risk.contracts -t risk.installments -t risk.gps_ingestion_runs -t risk.gps_events -t risk.gps_daily \
  | gzip > ../../ml/data/salidas/datos_reales_1nov.sql.gz
gunzip -c ../../ml/data/salidas/datos_reales_1nov.sql.gz | ssh ubuntu@147.224.236.134 \
  'cd ~/pulso-ia && docker compose -f docker-compose.prod.yml exec -T db psql -U pulso_admin -d pulso -q -v ON_ERROR_STOP=1'
```

Después, la corrida del modelo (la genera `ml/src/modelo/entrenar.py` en tu PC):

```bash
scp ../../ml/data/salidas/corrida_panel.json ubuntu@147.224.236.134:pulso-ia/
# en el VPS: la fila «Importar una corrida del modelo» de la tabla de arriba; luego borrar el JSON
```

Cada corrida importada pasa a ser la vigente (la más reciente gana); las anteriores quedan como historial.

## Notas

- **No borrar el volumen `caddy_data`:** guarda el certificado. Let's Encrypt limita cuántos se
  pueden pedir por semana.
- **Rollback:** cada imagen queda etiquetada con su commit (`:<sha>`). Una migración ya aplicada
  no se deshace sola: se corrige con una migración nueva.
- **IP de los usuarios:** detrás del rewrite de Vercel, la IP que llega es la de Vercel.
- **Límite de intentos por IP:** el Caddy estándar no lo trae (requiere un plugin). Protege el
  bloqueo por cuenta (5 intentos → 15 min).
