"""Qué puede salir hacia el modelo de lenguaje externo (Gemini) y qué no.

Regla de Millennium: la data es confidencial y solo para el equipo y el reto. Por eso al LLM
NUNCA se le envía:
  - código de cliente, código de unidad o placa, zona ni coordenadas;
  - texto libre escrito por personas sobre el cliente (comentarios del Excel, notas de gestiones);
  - fechas exactas de pago (se envían días de atraso y estados, que no identifican a nadie).

Solo viajan cifras agregadas que el propio modelo ya calculó (ver contexto.py), y todo texto que
sale (incluida la pregunta del analista) pasa antes por `tachar`.
"""

import re

OMITIDO = "[dato omitido]"

# Orden importa: primero lo más específico.
_PATRONES = [
    re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"),                  # correos
    re.compile(r"\bCLI\s*-?\s*\d{3,}\b", re.IGNORECASE),        # código de cliente (p. ej. CLI00000)
    re.compile(r"\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{2,}-?[A-Z0-9]{3,}\b", re.IGNORECASE),  # placas / códigos de unidad
    re.compile(r"(?<![\w-])(?!\d{4}-\d{2}-\d{2}(?!\d))\+?\d[\d\s-]{6,}\d"),  # teléfonos, DNI, RUC, cuentas (no fechas ISO)
    re.compile(r"-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}"),   # pares de coordenadas
]


def tachar(texto: str) -> str:
    """Reemplaza por [dato omitido] cualquier cosa que parezca un identificador o dato de contacto."""
    for p in _PATRONES:
        texto = p.sub(OMITIDO, texto)
    return texto


def tachar_todo(valor):
    """`tachar` aplicado a cada texto dentro de un dict/lista (las cifras quedan igual)."""
    if isinstance(valor, str):
        return tachar(valor)
    if isinstance(valor, dict):
        return {tachar(str(k)): tachar_todo(v) for k, v in valor.items()}
    if isinstance(valor, list):
        return [tachar_todo(v) for v in valor]
    return valor
