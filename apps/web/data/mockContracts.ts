/**
 * Dataset simulado de PULSO IA — 12 contratos vehiculares ficticios.
 * Cero PII real: conductores identificados solo por alias interno.
 * Historial semanal S43–S48 (corte vigente: S48 · 29 Nov 2026).
 */

export type VehicleType = "Auto" | "Moto" | "Moto Eléctrica";

export type GpsQualityStatus = "CONFIABLE" | "SIN_SENAL" | "FALLA_BATERIA";

export type WorkflowStatus =
  | "PENDIENTE"
  | "MENSAJE_APROBADO"
  | "ACUERDO"
  | "SOPORTE_TECNICO";

/**
 * Semana ISO ("S48"). Abierto a cualquier corte real que devuelva la API (GET /cortes);
 * los literales solo documentan las semanas del dataset simulado.
 */
export type WeekId = "S43" | "S44" | "S45" | "S46" | "S47" | "S48" | (string & {});

export interface WeeklyActivity {
  week: WeekId;
  km: number;
  meta: number;
  gpsPct: number;
}

export interface Agreement {
  amount: number;
  promiseDate: string;
  followUpDate: string;
  note: string;
}

export type FaultType =
  | "Batería"
  | "GPS desconectado"
  | "Motor o mecánica"
  | "Llantas o frenos"
  | "Otro";

export interface TechSupport {
  faultType: FaultType;
  driverConfirmed: boolean;
  note: string;
}

/**
 * Lo que calculó el servidor (modelo + política activa). Solo llega con datos de la API: si está,
 * el panel ordena con esto y no recalcula el riesgo con la fórmula de la demo.
 */
export interface ModelOutput {
  /** final_probability del modelo (0–1). */
  probability: number;
  /** Probabilidad + ajustes de las reglas activas (0–1). */
  score: number;
  rank: number;
  prioritized: boolean;
  /** Una regla lo saca de la cola (p. ej. ya está en mora y en gestión). */
  excluded: boolean;
  rulesApplied: string[];
  riskLevel?: "low" | "medium" | "high";
  portfolioStatus?: "al_dia" | "en_mora";
  signalState: "normal" | "sin_senal" | "caida_actividad" | "sin_datos";
  gpsCoverage7d?: number;
  distanceRatio7d28d?: number;
}

export interface ContractAlert {
  contractId: string;
  unitId: string;
  vehicleType: VehicleType;
  shifts: 1 | 2;
  shiftLabel: string;
  driverAlias: string;
  weeklyInstallment: number;
  daysPastDue: number;
  /** Riesgo por historial de pagos al corte vigente (0–1). */
  basePaymentScore: number;
  /** Patrón multi-turno de caída de movilidad (0–1), modelo L4. */
  mobilityDropScore: number;
  /** El equipo reporta bajo voltaje: la pérdida de señal se atribuye a batería. */
  batteryAlert: boolean;
  weeklyActivityHistory: WeeklyActivity[];
  agentReason: string;
  agentEvidenceTags: string[];
  agentSuggestedAction: string;
  whatsappDraft: string;
  workflowStatus: WorkflowStatus;
  agreement?: Agreement;
  techSupport?: TechSupport;
  model?: ModelOutput;
}

export interface WeekOption {
  id: WeekId;
  label: string;
  date: string;
}

export const WEEKS: WeekOption[] = [
  { id: "S43", label: "S43", date: "25 Oct 2026" },
  { id: "S44", label: "S44", date: "1 Nov 2026" },
  { id: "S45", label: "S45", date: "8 Nov 2026" },
  { id: "S46", label: "S46", date: "15 Nov 2026" },
  { id: "S47", label: "S47", date: "22 Nov 2026" },
  { id: "S48", label: "S48", date: "29 Nov 2026" },
];

const WEEK_IDS: WeekId[] = WEEKS.map((w) => w.id);

function history(
  meta: number,
  km: [number, number, number, number, number, number],
  gps: [number, number, number, number, number, number],
): WeeklyActivity[] {
  return WEEK_IDS.map((week, i) => ({ week, km: km[i], meta, gpsPct: gps[i] }));
}

const GPS_STABLE: [number, number, number, number, number, number] = [
  96, 97, 96, 95, 96, 96,
];

export const mockContracts: ContractAlert[] = [
  {
    contractId: "ML-0241",
    unitId: "VEH-104",
    vehicleType: "Auto",
    shifts: 2,
    shiftLabel: "Día y noche",
    driverAlias: "Conductor A-17",
    weeklyInstallment: 420,
    daysPastDue: 0,
    basePaymentScore: 0.71,
    mobilityDropScore: 0.82,
    batteryAlert: false,
    weeklyActivityHistory: history(
      1400,
      [1460, 1420, 1480, 1440, 1010, 760],
      [97, 96, 96, 97, 96, 96],
    ),
    agentReason:
      "La unidad recorre 48% menos que su línea base con GPS confiable y el turno noche desapareció hace dos semanas. Sumado a dos pagos parciales en octubre, la cuota del 7 de diciembre está en riesgo.",
    agentEvidenceTags: [
      "Km −48% vs. línea base",
      "GPS 96% cobertura",
      "Turno noche ausente 2 semanas",
      "2 pagos parciales en octubre",
    ],
    agentSuggestedAction:
      "Llamada preventiva hoy y ofrecer dividir la próxima cuota en dos pagos.",
    whatsappDraft:
      "Hola, te saluda el equipo de cobranza preventiva. Vimos que en las últimas semanas la unidad VEH-104 está trabajando menos en la noche. ¿Todo bien con el auto? Si te ayuda, podemos dividir la cuota del lunes en dos partes. Respóndenos por aquí y lo coordinamos.",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0187",
    unitId: "VEH-311",
    vehicleType: "Moto",
    shifts: 1,
    shiftLabel: "Día",
    driverAlias: "Conductor B-04",
    weeklyInstallment: 180,
    daysPastDue: 2,
    basePaymentScore: 0.78,
    mobilityDropScore: 0.55,
    batteryAlert: false,
    weeklyActivityHistory: history(
      900,
      [880, 910, 870, 850, 520, 330],
      [95, 94, 92, 88, 52, 31],
    ),
    agentReason:
      "Lleva 2 días de atraso y tres semanas con pagos fuera de fecha. La caída de kilómetros coincide con una cobertura GPS de 31%: no se interpreta como inactividad, el riesgo viene del historial de pagos.",
    agentEvidenceTags: [
      "2 días de atraso",
      "3 pagos fuera de fecha",
      "GPS 31% cobertura",
      "Sin señal ≠ inactividad",
    ],
    agentSuggestedAction:
      "Confirmar con el conductor si la moto está operando y agendar revisión del equipo GPS.",
    whatsappDraft:
      "Hola, te escribe el equipo de cobranza preventiva. Notamos que la cuota de esta semana sigue pendiente y que el GPS de tu moto VEH-311 casi no envía señal. ¿Sigues trabajando con normalidad? Cuéntanos y vemos juntos una fecha de pago que te acomode.",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0312",
    unitId: "VEH-218",
    vehicleType: "Moto Eléctrica",
    shifts: 2,
    shiftLabel: "Mañana y tarde",
    driverAlias: "Conductor C-22",
    weeklyInstallment: 210,
    daysPastDue: 0,
    basePaymentScore: 0.44,
    mobilityDropScore: 0.74,
    batteryAlert: false,
    weeklyActivityHistory: history(
      700,
      [720, 700, 710, 690, 520, 415],
      [93, 92, 94, 91, 92, 92],
    ),
    agentReason:
      "Recorre 41% menos y las paradas de recarga se alargaron de 40 a 95 minutos. Patrón compatible con degradación de batería de tracción: menos viajes, menos ingresos antes del cobro.",
    agentEvidenceTags: [
      "Km −41% vs. línea base",
      "Recarga 95 min promedio",
      "GPS 92% cobertura",
      "Pagos al día",
    ],
    agentSuggestedAction:
      "Ofrecer revisión de batería en taller aliado antes del cobro del lunes.",
    whatsappDraft:
      "Hola, te saluda el equipo de PULSO. Vimos que tu moto VEH-218 está pasando más tiempo cargando de lo normal. Podemos agendarte una revisión de batería sin costo en un taller aliado esta semana. ¿Qué día te queda mejor?",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0098",
    unitId: "VEH-045",
    vehicleType: "Auto",
    shifts: 1,
    shiftLabel: "Día",
    driverAlias: "Conductor A-03",
    weeklyInstallment: 390,
    daysPastDue: 0,
    basePaymentScore: 0.22,
    mobilityDropScore: 0.18,
    batteryAlert: false,
    weeklyActivityHistory: history(
      1300,
      [1290, 1310, 1320, 1280, 1270, 1240],
      [98, 98, 97, 98, 98, 98],
    ),
    agentReason:
      "Actividad estable dentro de la meta semanal y 14 cuotas consecutivas pagadas a tiempo. No requiere gestión esta semana.",
    agentEvidenceTags: [
      "Km −5% vs. línea base",
      "GPS 98% cobertura",
      "14 cuotas puntuales",
    ],
    agentSuggestedAction: "Sin acción. Mantener monitoreo semanal.",
    whatsappDraft:
      "Hola, gracias por mantener tus cuotas al día. Si en algún momento necesitas apoyo con tu unidad VEH-045, escríbenos por aquí.",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0420",
    unitId: "VEH-502",
    vehicleType: "Moto",
    shifts: 2,
    shiftLabel: "Día y noche",
    driverAlias: "Conductor B-19",
    weeklyInstallment: 175,
    daysPastDue: 1,
    basePaymentScore: 0.61,
    mobilityDropScore: 0.67,
    batteryAlert: true,
    weeklyActivityHistory: history(
      850,
      [860, 840, 830, 850, 610, 252],
      [96, 95, 94, 90, 48, 12],
    ),
    agentReason:
      "La señal cayó a 12% junto con alertas de bajo voltaje desde el martes. Es una falla de batería, no abandono de la unidad; si la moto no opera, el conductor pierde ingresos y la cuota se compromete.",
    agentEvidenceTags: [
      "GPS 12% cobertura",
      "Bajo voltaje desde el martes",
      "1 día de atraso",
      "Turno noche activo hasta S46",
    ],
    agentSuggestedAction:
      "Derivar a soporte técnico y confirmar con el conductor el estado de la batería.",
    whatsappDraft:
      "Hola, te escribe el equipo de PULSO. El equipo de tu moto VEH-502 nos reporta batería baja desde el martes. ¿La moto está funcionando? Si necesitas, te derivamos hoy mismo a un taller aliado para revisarla.",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0156",
    unitId: "VEH-133",
    vehicleType: "Auto",
    shifts: 2,
    shiftLabel: "Día y noche",
    driverAlias: "Conductor A-28",
    weeklyInstallment: 450,
    daysPastDue: 0,
    basePaymentScore: 0.35,
    mobilityDropScore: 0.4,
    batteryAlert: false,
    weeklyActivityHistory: history(
      1450,
      [1430, 1450, 1460, 1420, 1300, 1130],
      [95, 96, 95, 94, 95, 95],
    ),
    agentReason:
      "Baja moderada de 22% en kilómetros, concentrada en el turno de día. Pagos regulares. Vigilar si la tendencia continúa la próxima semana.",
    agentEvidenceTags: [
      "Km −22% vs. línea base",
      "GPS 95% cobertura",
      "Pagos regulares",
    ],
    agentSuggestedAction: "Monitorear. Sin contacto esta semana.",
    whatsappDraft:
      "Hola, te saluda el equipo de PULSO. Queríamos saber cómo va la semana con la unidad VEH-133. Si necesitas algo, escríbenos por aquí.",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0275",
    unitId: "VEH-390",
    vehicleType: "Moto Eléctrica",
    shifts: 1,
    shiftLabel: "Tarde",
    driverAlias: "Conductor C-09",
    weeklyInstallment: 205,
    daysPastDue: 3,
    basePaymentScore: 0.85,
    mobilityDropScore: 0.38,
    batteryAlert: false,
    weeklyActivityHistory: history(
      650,
      [640, 660, 630, 650, 600, 525],
      [90, 89, 91, 89, 88, 89],
    ),
    agentReason:
      "La movilidad se mantiene cerca de la meta, pero acumula 3 días de atraso y cuatro cuotas pagadas tarde en el último mes. El riesgo es de flujo de caja, no de actividad.",
    agentEvidenceTags: [
      "3 días de atraso",
      "4 cuotas tardías en 30 días",
      "Km −18% vs. línea base",
      "GPS 89% cobertura",
    ],
    agentSuggestedAction:
      "Proponer acuerdo de pago con fecha compromiso esta semana.",
    whatsappDraft:
      "Hola, te escribe el equipo de cobranza preventiva. Tu cuota de la moto VEH-390 lleva 3 días pendiente. Queremos ayudarte a ponerte al día: ¿te parece si acordamos una fecha de pago para esta semana?",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0333",
    unitId: "VEH-271",
    vehicleType: "Auto",
    shifts: 1,
    shiftLabel: "Noche",
    driverAlias: "Conductor A-11",
    weeklyInstallment: 400,
    daysPastDue: 0,
    basePaymentScore: 0.3,
    mobilityDropScore: 0.62,
    batteryAlert: false,
    weeklyActivityHistory: history(
      1200,
      [1190, 1210, 1180, 1220, 800, 590],
      [97, 96, 95, 94, 60, 44],
    ),
    agentReason:
      "Los kilómetros registrados bajan 51%, pero la cobertura GPS también cayó a 44%. Con pagos puntuales, la evidencia apunta a un problema de señal y no a inactividad.",
    agentEvidenceTags: [
      "GPS 44% cobertura",
      "Sin señal ≠ inactividad",
      "Pagos puntuales",
      "Km registrados −51%",
    ],
    agentSuggestedAction:
      "Revisar instalación del GPS en el próximo mantenimiento. Sin gestión de cobranza.",
    whatsappDraft:
      "Hola, te saluda el equipo de PULSO. El GPS de tu unidad VEH-271 está enviando poca señal. ¿Podemos coordinar una revisión rápida del equipo en tu próximo mantenimiento?",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0061",
    unitId: "VEH-018",
    vehicleType: "Moto",
    shifts: 1,
    shiftLabel: "Día",
    driverAlias: "Conductor B-01",
    weeklyInstallment: 165,
    daysPastDue: 0,
    basePaymentScore: 0.15,
    mobilityDropScore: 0.12,
    batteryAlert: false,
    weeklyActivityHistory: history(
      800,
      [780, 790, 800, 790, 810, 825],
      GPS_STABLE,
    ),
    agentReason:
      "Actividad por encima de su línea base y pagos puntuales desde el inicio del contrato.",
    agentEvidenceTags: ["Km +4% vs. línea base", "GPS 96% cobertura", "Pagos puntuales"],
    agentSuggestedAction: "Sin acción. Candidato a beneficio por buen pagador.",
    whatsappDraft:
      "Hola, gracias por tu puntualidad con las cuotas de la moto VEH-018. Pronto te contaremos sobre beneficios para buenos pagadores.",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0389",
    unitId: "VEH-447",
    vehicleType: "Moto Eléctrica",
    shifts: 2,
    shiftLabel: "Mañana y tarde",
    driverAlias: "Conductor C-14",
    weeklyInstallment: 215,
    daysPastDue: 0,
    basePaymentScore: 0.52,
    mobilityDropScore: 0.58,
    batteryAlert: false,
    weeklyActivityHistory: history(
      700,
      [710, 690, 700, 720, 560, 450],
      [92, 91, 90, 92, 91, 91],
    ),
    agentReason:
      "Caída de 37% en kilómetros tras perder el turno de tarde. El conductor ya aceptó un acuerdo de pago parcial; el seguimiento está agendado.",
    agentEvidenceTags: [
      "Km −37% vs. línea base",
      "Turno tarde ausente",
      "GPS 91% cobertura",
      "Acuerdo vigente",
    ],
    agentSuggestedAction: "Cumplir el seguimiento agendado del acuerdo.",
    whatsappDraft:
      "Hola, te recordamos que el miércoles 2 de diciembre vence el pago acordado de S/ 110 por la moto VEH-447. Cualquier cambio, avísanos por aquí.",
    workflowStatus: "ACUERDO",
    agreement: {
      amount: 110,
      promiseDate: "2026-12-02",
      followUpDate: "2026-12-03",
      note: "Paga la mitad el miércoles y el resto con la cuota del lunes.",
    },
  },
  {
    contractId: "ML-0212",
    unitId: "VEH-260",
    vehicleType: "Auto",
    shifts: 2,
    shiftLabel: "Día y noche",
    driverAlias: "Conductor A-35",
    weeklyInstallment: 430,
    daysPastDue: 0,
    basePaymentScore: 0.48,
    mobilityDropScore: 0.28,
    batteryAlert: false,
    weeklyActivityHistory: history(
      1350,
      [1340, 1360, 1330, 1370, 1250, 1185],
      [94, 95, 95, 94, 95, 95],
    ),
    agentReason:
      "Movilidad estable con una baja leve de 12%. Un pago parcial en noviembre eleva el riesgo de pagos, aún por debajo del corte.",
    agentEvidenceTags: [
      "Km −12% vs. línea base",
      "1 pago parcial en noviembre",
      "GPS 95% cobertura",
    ],
    agentSuggestedAction: "Monitorear. Recordatorio amable antes del cobro.",
    whatsappDraft:
      "Hola, te recordamos que el lunes vence la cuota de la unidad VEH-260. Si necesitas coordinar algo, escríbenos por aquí.",
    workflowStatus: "PENDIENTE",
  },
  {
    contractId: "ML-0144",
    unitId: "VEH-089",
    vehicleType: "Moto",
    shifts: 2,
    shiftLabel: "Día y noche",
    driverAlias: "Conductor B-26",
    weeklyInstallment: 170,
    daysPastDue: 0,
    basePaymentScore: 0.26,
    mobilityDropScore: 0.46,
    batteryAlert: false,
    weeklyActivityHistory: history(
      880,
      [870, 860, 880, 860, 640, 485],
      [94, 93, 92, 90, 55, 38],
    ),
    agentReason:
      "La señal GPS bajó a 38% en las dos últimas semanas. Los kilómetros registrados caen 44%, pero sin señal confiable no se puede afirmar inactividad.",
    agentEvidenceTags: [
      "GPS 38% cobertura",
      "Sin señal ≠ inactividad",
      "Pagos puntuales",
    ],
    agentSuggestedAction:
      "Verificar el equipo GPS. Sin gestión de cobranza por ahora.",
    whatsappDraft:
      "Hola, te saluda el equipo de PULSO. El GPS de tu moto VEH-089 casi no está enviando señal. ¿Podemos coordinar una revisión rápida del equipo esta semana?",
    workflowStatus: "PENDIENTE",
  },
];

/**
 * Mapa por zonas simulado (forma de GET /alertas/zonas). Solo centros de celdas de ~11 km sobre
 * Lima Metropolitana; ninguna posición real de un vehículo.
 */
export const mockZoneMap = {
  run_id: 0,
  cutoff_at: "2026-11-30T05:00:00Z",
  zonas: [
    { zona_id: "-121_-771", centro_lat: -12.05, centro_lng: -77.05, contratos: 5, priorizadas: 2, riesgo_promedio: 0.58 },
    { zona_id: "-120_-770", centro_lat: -11.95, centro_lng: -76.95, contratos: 4, priorizadas: 1, riesgo_promedio: 0.44 },
    { zona_id: "-122_-770", centro_lat: -12.15, centro_lng: -76.95, contratos: 3, priorizadas: 0, riesgo_promedio: 0.31 },
  ],
  otras_zonas: { contratos: 0, priorizadas: 0 },
  min_contratos_por_zona: 3,
  tamano_celda_km: 11,
};
