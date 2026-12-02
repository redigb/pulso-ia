"""Cliente mínimo de la API de Gemini (REST, sin dependencias nuevas).

La clave va en la cabecera x-goog-api-key, nunca en la URL (así no queda en logs de proxies).
No se registra el contenido de las preguntas ni de las respuestas.
"""

import json
import logging
import time
import urllib.error
import urllib.request

_URL = "https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent"
_log = logging.getLogger("pulso.asistente")


class GeminiNoDisponible(Exception):
    """Cualquier falla (red, cuota, clave, respuesta bloqueada): el servicio usa la explicación local."""


def generar(clave: str, modelo: str, instrucciones: str, turnos: list[dict], timeout: float = 12) -> str:
    """turnos: [{"rol": "user"|"model", "texto": str}, ...] → texto de la respuesta."""
    cuerpo = {
        "systemInstruction": {"parts": [{"text": instrucciones}]},
        "contents": [{"role": t["rol"], "parts": [{"text": t["texto"]}]} for t in turnos],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 700},
    }
    req = urllib.request.Request(
        _URL.format(modelo=modelo),
        data=json.dumps(cuerpo).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": clave},
        method="POST",
    )
    for intento in (1, 2):  # un reintento si el modelo está saturado (429/5xx)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                datos = json.load(r)
            break
        except urllib.error.HTTPError as e:
            _log.warning("Gemini (%s) respondió HTTP %s", modelo, e.code)  # sin cuerpo: podría repetir el prompt
            if intento == 2 or e.code not in (429, 500, 502, 503, 504):
                raise GeminiNoDisponible from None
            time.sleep(1.5)
        except (urllib.error.URLError, TimeoutError, ValueError) as e:
            _log.warning("Gemini (%s) no disponible: %s", modelo, type(e).__name__)
            raise GeminiNoDisponible from None

    try:
        partes = datos["candidates"][0]["content"]["parts"]
        texto = "".join(p.get("text", "") for p in partes).strip()
    except (KeyError, IndexError, TypeError):
        texto = ""
    if not texto:
        raise GeminiNoDisponible
    return texto
