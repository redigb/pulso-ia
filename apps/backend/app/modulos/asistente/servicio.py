"""Asistente que explica la predicción de un contrato en lenguaje simple.

Con GEMINI_API_KEY usa Gemini; sin clave, o si Gemini falla, responde con una explicación
armada aquí mismo a partir de la misma evidencia (la demo nunca se rompe).
"""

import json
import threading
import time
from collections import defaultdict, deque

from psycopg import Connection

from app.core.config import get_settings
from app.core.errores import ErrorDeNegocio
from app.modulos.asistente import contexto as ctx
from app.modulos.asistente import gemini
from app.modulos.asistente.privacidad import tachar

MAX_PREGUNTAS = 30          # por usuario …
VENTANA_SEGUNDOS = 600      # … cada 10 minutos
MAX_TURNOS_HISTORIAL = 6

GLOSARIO = {
    "historial_de_atrasos": "proporción de cuotas pasadas pagadas con 7+ días de atraso",
    "atrasos_ultimas_4_cuotas": "cuántas de las últimas 4 cuotas se pagaron tarde",
    "dias_de_atraso_promedio": "días de atraso promedio al completar cada cuota",
    "peor_atraso_reciente": "el mayor atraso entre las últimas 3 cuotas",
    "atraso_reciente": "atraso promedio de las últimas 3 cuotas",
    "cuotas_vencidas_sin_pagar": "cuotas ya vencidas que siguen sin completarse al corte",
    "dias_con_cuota_vencida": "cuántos días lleva abierta la cuota vencida más antigua",
    "demora_en_empezar_a_pagar": "días que suele tardar en hacer el primer pago de cada cuota",
    "pagos_puntuales": "proporción de cuotas pagadas a tiempo",
    "cuota_ya_pagada": "la cuota ya se pagó por adelantado antes del corte",
    "cuota_con_pago_parcial": "la cuota tiene un pago parcial",
    "vence_en_2da_semana": "la cuota vence en la segunda semana después del corte",
    "en_mora_al_corte": "el contrato tenía una cuota con 7+ días de atraso al corte",
    "cuotas_adelantadas": "cuotas futuras que ya estaban pagadas al corte",
    # nombres de corridas anteriores
    "atrasos_ultimas_4": "cuántas de las últimas 4 cuotas se pagaron tarde",
    "atraso_ultima_cuota": "atraso de la última cuota",
    "atraso_promedio_dias": "días de atraso promedio al completar cada cuota",
}


def _legible(nombre: str) -> str:
    return GLOSARIO.get(nombre, nombre.replace("sin_dato:", "sin dato de ").replace("_", " "))

INSTRUCCIONES = f"""Eres el asistente de cobranza preventiva de Pulso IA (leasing vehicular, Perú).
Explicas a un analista de cobranzas por qué el modelo asignó cierto riesgo a UN contrato.

Reglas estrictas:
1. Usa SOLO la evidencia JSON que recibes. Si algo no está en la evidencia, di que no lo tienes. No inventes cifras.
2. No intentes identificar al cliente ni deducir nombres, domicilio, rutas, rutinas ni datos personales.
   Si te lo piden, responde que por privacidad no es posible.
3. El riesgo es una estimación del modelo, no una certeza. La decisión final es del analista.
4. El GPS es contexto (actividad y señal), no entra al puntaje. "Sin señal" puede ser una falla del equipo, no abandono.
5. Si recomiendas un siguiente paso, que sea preventivo y respetuoso (contacto, recordatorio, acuerdo de pago).
   Nunca sugieras presión, amenazas ni acciones legales.
6. Español claro y breve: máximo 140 palabras, con viñetas. Traduce los nombres de variables a lenguaje simple.
7. En "variables_que_mas_pesan", un valor positivo sube el riesgo y uno negativo lo baja.
   NUNCA muestres esos valores (son log-odds y el analista no los entiende): dilo con palabras,
   "pesa mucho" (1.5 o más), "pesa bastante" (0.5 a 1.5) o "pesa poco" (menos de 0.5).

Significado de las variables:
{json.dumps(GLOSARIO, ensure_ascii=False, indent=0)}
"""

PREGUNTA_INICIAL = "Explica en pocas viñetas por qué este contrato tiene este nivel de riesgo y qué conviene revisar."

_uso: dict[int, deque] = defaultdict(deque)
_candado = threading.Lock()


class DemasiadasPreguntas(ErrorDeNegocio):
    status = 429


def disponible() -> bool:
    return bool(get_settings().gemini_api_key)


def _controlar_uso(usuario_id: int) -> None:
    ahora = time.monotonic()
    with _candado:
        q = _uso[usuario_id]
        while q and ahora - q[0] > VENTANA_SEGUNDOS:
            q.popleft()
        if len(q) >= MAX_PREGUNTAS:
            raise DemasiadasPreguntas("Alcanzaste el límite de preguntas al asistente. Intenta en unos minutos.")
        q.append(ahora)


def explicar(conn: Connection, usuario_id: int, client_code: str, pregunta: str | None, historial: list[dict]) -> dict:
    _controlar_uso(usuario_id)
    evidencia = ctx.armar(conn, client_code.upper())
    pregunta_limpia = tachar((pregunta or "").strip()) or PREGUNTA_INICIAL

    s = get_settings()
    if s.gemini_api_key:
        turnos = [{"rol": "user", "texto": "Evidencia del contrato (JSON):\n" + json.dumps(evidencia, ensure_ascii=False)},
                  {"rol": "model", "texto": "Entendido. Responderé solo con esa evidencia."}]
        for t in historial[-MAX_TURNOS_HISTORIAL:]:
            turnos.append({"rol": "model" if t["rol"] == "asistente" else "user", "texto": tachar(t["texto"])})
        turnos.append({"rol": "user", "texto": pregunta_limpia})
        # Modelo principal y, si está saturado, el de respaldo (ambos de la misma familia).
        for modelo in dict.fromkeys(m for m in (s.gemini_model, s.gemini_model_respaldo) if m):
            try:
                respuesta = gemini.generar(s.gemini_api_key, modelo, INSTRUCCIONES, turnos)
                return {"respuesta": tachar(respuesta), "fuente": "gemini", "pregunta_enviada": pregunta_limpia,
                        "datos_enviados": evidencia}
            except gemini.GeminiNoDisponible:
                continue

    return {"respuesta": explicacion_local(evidencia), "fuente": "local", "pregunta_enviada": pregunta_limpia,
            "datos_enviados": evidencia}


def explicacion_local(e: dict) -> str:
    """Misma evidencia, sin LLM: viñetas fijas. Respaldo si no hay clave o Gemini falla."""
    r = e["riesgo_contrato"]
    lineas = [
        f"- Riesgo **{r['nivel']}**: {r['probabilidad_pct']} % de probabilidad de atraso de 7+ días "
        f"(puesto {r['puesto_en_la_lista']} de {r['total_contratos']}"
        + (", priorizado esta semana)." if r["priorizado_esta_semana"] else ").")
    ]
    for nombre, valor in sorted(e["variables_que_mas_pesan"].items(), key=lambda kv: -abs(kv[1])):
        efecto = "sube" if valor > 0 else "baja"
        lineas.append(f"- {_legible(nombre).capitalize()}: {efecto} el riesgo.")
    atrasadas = [c for c in e["ultimas_cuotas"] if "atraso" in c["estado"] or c["estado"] in ("sin pago", "pago parcial, sin completar")]
    if e["ultimas_cuotas"]:
        lineas.append(f"- De las últimas {len(e['ultimas_cuotas'])} cuotas vencidas, {len(atrasadas)} con atraso o sin completar.")
    g = e["gps_28_dias_antes_del_corte"]
    lineas.append(f"- GPS: {g['estado_senal']} (contexto, no entra al puntaje).")
    if r["reglas_del_panel_aplicadas"]:
        lineas.append("- Reglas del panel aplicadas: " + ", ".join(r["reglas_del_panel_aplicadas"]) + ".")
    lineas.append("- Siguiente paso sugerido: contacto preventivo y, si aplica, un acuerdo de pago. La decisión es del analista.")
    return "\n".join(lineas)
