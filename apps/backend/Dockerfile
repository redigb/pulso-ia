# Imagen de la API de Pulso IA. La construye GitHub Actions (amd64 y arm64) y la publica en GHCR.
# No lleva secretos ni datos: la configuración llega por variables de entorno en el servidor.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app ./app
COPY db/migrations ./db/migrations
COPY db/seeds ./db/seeds
COPY scripts/__init__.py scripts/migrar.py scripts/usuarios.py scripts/importar_corrida.py ./scripts/

# Sin privilegios de root dentro del contenedor.
RUN useradd --system --uid 10001 --no-create-home pulso
USER pulso

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/salud', timeout=4)"

# --proxy-headers: la IP real del cliente llega de Caddy (X-Forwarded-For). Es seguro confiar en
# cualquier origen porque el puerto solo se publica en 127.0.0.1 del servidor.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", \
     "--proxy-headers", "--forwarded-allow-ips", "*", "--no-server-header"]
