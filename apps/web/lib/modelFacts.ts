/**
 * Hechos verificados del modelo Pulso IA (fase 4 · cambio de reglas Millennium).
 * Fuente: resumen del equipo de ML del 1 dic 2026 (outputs/FOLD_DIAGNOSTICS.md y RULE_CHANGE_REPORT.md).
 * Son resultados del baseline local de referencia; el entrenamiento definitivo corre en Colab.
 * Única fuente para la landing y el panel: si ML publica cifras nuevas, se cambian solo aquí.
 */

export const METRICA_OFICIAL = "Recall@20%";

export interface Entregable {
  id: "E1" | "E2";
  nombre: string;
  unidad: string;
  filas: number;
  /** Qué cuenta como positivo. */
  etiqueta: string;
  /** Hasta cuándo se permite información. */
  informacion: string;
  recallTest: number;
  /** Mejor Recall@20% posible con esa prevalencia y ese k. */
  techo: number;
  k: number;
  prevalencia: string;
  lectura: string;
}

export const ENTREGABLES: [Entregable, Entregable] = [
  {
    id: "E1",
    nombre: "Riesgo por contrato",
    unidad: "contrato",
    filas: 492,
    etiqueta: "La cuota del horizonte de 14 días vence sin cubrirse.",
    informacion: "Pagos y GPS hasta el 01/11/2026.",
    recallTest: 0.2683,
    techo: 0.2683,
    k: 99,
    prevalencia: "62–74 %",
    lectura:
      "Llega al techo matemático (99 de 369 atrasos caben en el top 20 %). Es un problema de capacidad: con tantos atrasos, ningún modelo puede capturar más.",
  },
  {
    id: "E2",
    nombre: "Riesgo por cuota",
    unidad: "cuota",
    filas: 702,
    etiqueta: "La cuota (vence del 02 al 15 nov) se paga con 7 o más días de atraso o sigue impaga al 30/11.",
    informacion: "Clientes en mora al corte (351 × 2 cuotas) · GPS hasta el 08/11/2026.",
    recallTest: 0.818,
    techo: 1,
    k: 140,
    prevalencia: "~10 %",
    lectura:
      "Aquí sí hay margen: el top 20 % captura 8 de cada 10 cuotas que terminan en atraso. CatBoost con GPS iguala el Recall y sube el PR-AUC de 0.532 a 0.593.",
  },
];

/** Controles que prueban que el modelo no usa datos del futuro. */
export const VALIDACION = {
  antiFugaChecks: 1494,
  antiFugaDiscrepancias: 0,
  violacionesTargetE2: 0,
  foldsWalkForward: 3,
  pruebas: 29,
  positivosTestE2: 33,
};

export const DATOS_GPS = {
  puntos: "228.9 M",
  cacheGiB: 62.44,
  cobertura: 0.9,
  historico: "01 sep – 31 oct 2026",
  incremental: "01 – 08 nov 2026 (solo E2, 351 vehículos)",
  contratos: 498,
  cuotas: 5457,
};

/** Las tres huellas que el modelo saca del GPS. */
export const HUELLAS_GPS = [
  { nombre: "Mobility DNA", detalle: "Kilómetros, horas de manejo y rutina del vehículo." },
  { nombre: "Signal DNA", detalle: "Calidad de señal y GNSS: cuándo el dato es confiable." },
  { nombre: "Technical DNA", detalle: "Batería y desconexiones del equipo GPS." },
] as const;

/** Lo que falta confirmar con el sponsor: se muestra tal cual, sin suponer la respuesta. */
export const PENDIENTES_SPONSOR = [
  "Corte de E2: común al 08/11 o diferente por cuota.",
  "Redondeo oficial del top 20 %: hacia abajo o hacia arriba (98/99 en E1 · 140/141 en E2).",
  "Solo 3 folds y 33 positivos en el test de E2: la incertidumbre es alta.",
  "Las cuotas del 02 al 15 nov aún no tienen etiqueta real: no se inventan.",
];

export const pct = (r: number, digits = 1) =>
  `${(r * 100).toLocaleString("es-PE", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
