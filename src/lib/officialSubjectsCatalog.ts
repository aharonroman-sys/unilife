import type { CenterId, Subject } from '../types/unilife';

export interface OfficialDegreeOption {
  value: string;
  label: string;
  shortLabel: string;
  centerId: CenterId;
  maxCourse: number;
}

export const OFFICIAL_ACADEMY_DEGREES: OfficialDegreeOption[] = [
  {
    value: 'Ingeniería Mecánica',
    label: 'Grado en Ingeniería Mecánica (GIM - ETSIA)',
    shortLabel: 'Ing. Mecánica',
    centerId: 'etsia',
    maxCourse: 4,
  },
  {
    value: 'Ingeniería Eléctrica',
    label: 'Grado en Ingeniería Eléctrica (GIE - ETSIA)',
    shortLabel: 'Ing. Eléctrica',
    centerId: 'etsia',
    maxCourse: 4,
  },
  {
    value: 'Ingeniería Electrónica Industrial',
    label: 'Grado en Ingeniería Electrónica Industrial (GIEI - ETSIA)',
    shortLabel: 'Ing. Electrónica',
    centerId: 'etsia',
    maxCourse: 4,
  },
  {
    value: 'Ingeniería en Tecnologías Industriales',
    label: 'Grado en Ingeniería en Tecnologías Industriales (GITI - ETSIA)',
    shortLabel: 'Tecnologías Ind.',
    centerId: 'etsia',
    maxCourse: 4,
  },
  {
    value: 'Administración y Dirección de Empresas (ADE)',
    label: 'Grado en Administración y Dirección de Empresas (ADE)',
    shortLabel: 'ADE',
    centerId: 'etsia',
    maxCourse: 4,
  },
  {
    value: 'Grado en Derecho',
    label: 'Grado en Derecho (Campus de Algeciras)',
    shortLabel: 'Derecho',
    centerId: 'derecho',
    maxCourse: 4,
  },
  {
    value: 'Doble Grado Derecho-RRLL',
    label: 'Doble Grado en Derecho y RRLL y RRHH (Campus de Algeciras)',
    shortLabel: 'Doble Grado Derecho-RRLL',
    centerId: 'derecho',
    maxCourse: 5,
  },
  {
    value: 'Grado en Enfermería',
    label: 'Grado en Enfermería (Facultad de Enfermería de Algeciras)',
    shortLabel: 'Enfermería',
    centerId: 'enfermeria',
    maxCourse: 4,
  },
];

interface RawEntry {
  id: string;
  centerId: CenterId;
  degree: string;
  course: number;
  name: string;
  legacyIds?: string[];
  extraDegrees?: string[];
}

const DEG_GIM = 'Ingeniería Mecánica';
const DEG_GIE = 'Ingeniería Eléctrica';
const DEG_GIEI = 'Ingeniería Electrónica Industrial';
const DEG_GITI = 'Ingeniería en Tecnologías Industriales';
const DEG_ADE = 'Administración y Dirección de Empresas (ADE)';
const DEG_DER = 'Grado en Derecho';
const DEG_DG = 'Doble Grado Derecho-RRLL';
const DEG_RRLL = 'Grado en Relaciones Laborales y RRHH';
const DEG_ENF = 'Grado en Enfermería';

const ETSIA_1_NAMES: Array<{ slug: string; name: string; legacyIds?: string[] }> = [
  { slug: 'calc', name: 'Cálculo', legacyIds: ['ets-1'] },
  { slug: 'alg', name: 'Álgebra y Geometría', legacyIds: ['ets-2'] },
  { slug: 'fis1', name: 'Física I', legacyIds: ['ets-4'] },
  { slug: 'dao', name: 'Expresión Gráfica y DAO', legacyIds: ['ets-5'] },
  { slug: 'inf', name: 'Fundamentos de Informática', legacyIds: ['ets-6'] },
  { slug: 'fis2', name: 'Física II', legacyIds: ['ets-4'] },
  { slug: 'est', name: 'Estadística' },
  { slug: 'org', name: 'Organización y Gestión de Empresas' },
  { slug: 'mat', name: 'Ciencia e Ingeniería de los Materiales', legacyIds: ['ets-14'] },
  { slug: 'quim', name: 'Química' },
];

const ETSIA_2_NAMES: Array<{ slug: string; name: string; legacyIds?: string[] }> = [
  { slug: 'amat', name: 'Ampliación de Matemáticas', legacyIds: ['ets-3'] },
  { slug: 'erm', name: 'Elasticidad y Resistencia de Materiales', legacyIds: ['ets-9'] },
  { slug: 'amb', name: 'Tecnología Ambiental' },
  { slug: 'tmm', name: 'Teoría de Mecanismos y Máquinas', legacyIds: ['ets-10'] },
  { slug: 'term', name: 'Termotecnia', legacyIds: ['ets-7'] },
  { slug: 'aut', name: 'Automática', legacyIds: ['ets-13'] },
  { slug: 'elec', name: 'Electrónica', legacyIds: ['ets-12'] },
  { slug: 'etec', name: 'Electrotecnia', legacyIds: ['ets-11'] },
  { slug: 'fab', name: 'Ingeniería de Fabricación' },
  { slug: 'flu', name: 'Mecánica de Fluidos', legacyIds: ['ets-8'] },
];

const RAW_ENTRIES: RawEntry[] = [];

// 1-4. ETSIA 1º y 2º (comunes en GIM, GIE, GIEI, GITI)
for (const deg of [DEG_GIM, DEG_GIE, DEG_GIEI, DEG_GITI]) {
  for (const item of ETSIA_1_NAMES) {
    RAW_ENTRIES.push({
      id: item.legacyIds?.[0] && item.legacyIds.length === 1 && !['ets-4'].includes(item.legacyIds[0])
        ? item.legacyIds[0]
        : `etsia-1-${item.slug}`,
      centerId: 'etsia',
      degree: deg,
      course: 1,
      name: item.name,
      legacyIds: item.legacyIds,
    });
  }
  for (const item of ETSIA_2_NAMES) {
    RAW_ENTRIES.push({
      id: item.legacyIds?.[0] || `etsia-2-${item.slug}`,
      centerId: 'etsia',
      degree: deg,
      course: 2,
      name: item.name,
      legacyIds: item.legacyIds,
    });
  }
}

// 1. GIM 3º & 4º
const GIM_3_LIST: Array<{ id: string; name: string; legacyIds?: string[] }> = [
  { id: 'etsia-3-dib', name: 'Dibujo Industrial' },
  { id: 'gim-3-erm2', name: 'Elasticidad y Resistencia de Materiales II' },
  { id: 'gim-3-flumec', name: 'Ingeniería Fluidomecánica', legacyIds: ['ets-16'] },
  { id: 'gim-3-term', name: 'Ingeniería Térmica' },
  { id: 'gim-3-mat', name: 'Ingeniería y Tecnología de los Materiales' },
  { id: 'etsia-3-ges', name: 'Gestión de la Producción' },
  { id: 'etsia-3-prl', name: 'Prevención Industrial de Riesgos' },
  { id: 'ets-15', name: 'Cálculo y Diseño de Estructuras', legacyIds: ['ets-15'] },
  { id: 'gim-3-maq', name: 'Cálculo, Construcción y Ensayo de Máquinas' },
  { id: 'gim-3-graf', name: 'Ingeniería Gráfica' },
  { id: 'gim-3-tfab', name: 'Tecnologías de Fabricación' },
];
const GIM_4_LIST: Array<{ id: string; name: string; legacyIds?: string[] }> = [
  { id: 'etsia-4-proy', name: 'Proyectos de Ingeniería' },
  { id: 'etsia-4-pquim', name: 'Ingeniería de Procesos Químicos' },
  { id: 'gim-4-tecel', name: 'Tecnología Eléctrica' },
  { id: 'gim-4-inst', name: 'Instrumentación Electrónica y Medida' },
  { id: 'gim-4-ctrl', name: 'Ingeniería de Control' },
  { id: 'gim-4-estmet', name: 'Diseño de Estructuras Metálicas' },
  { id: 'gim-4-calidad', name: 'Control de Calidad en Procesos de Fabricación' },
  { id: 'gim-4-sold', name: 'Tecnología de la Soldadura' },
  { id: 'gim-4-genterm', name: 'Generación de Energía Térmica' },
];
for (const s of GIM_3_LIST) RAW_ENTRIES.push({ ...s, centerId: 'etsia', degree: DEG_GIM, course: 3 });
for (const s of GIM_4_LIST) RAW_ENTRIES.push({ ...s, centerId: 'etsia', degree: DEG_GIM, course: 4 });

// 2. GIE 3º & 4º
const GIE_3_LIST: Array<{ id: string; name: string; legacyIds?: string[] }> = [
  { id: 'etsia-3-dib', name: 'Dibujo Industrial' },
  { id: 'gie-3-instel', name: 'Instalaciones Eléctricas' },
  { id: 'gie-3-maqel', name: 'Máquinas Eléctricas' },
  { id: 'etsia-3-reg', name: 'Regulación Automática' },
  { id: 'gie-3-pot', name: 'Sistemas Electrónicos de Potencia' },
  { id: 'etsia-3-ges', name: 'Gestión de la Producción' },
  { id: 'etsia-3-prl', name: 'Prevención Industrial de Riesgos' },
  { id: 'gie-3-acc', name: 'Accionamientos Eléctricos' },
  { id: 'gie-3-centel', name: 'Centrales Eléctricas' },
  { id: 'gie-3-lin', name: 'Líneas y Redes Eléctricas' },
];
const GIE_4_LIST: Array<{ id: string; name: string; legacyIds?: string[] }> = [
  { id: 'etsia-4-proy', name: 'Proyectos de Ingeniería' },
  { id: 'gie-4-estind', name: 'Estructuras e Instalaciones Industriales' },
  { id: 'etsia-4-pquim', name: 'Ingeniería de Procesos Químicos' },
  { id: 'etsia-4-termind', name: 'Instalaciones Térmicas Industriales' },
  { id: 'etsia-4-mmaq', name: 'Mecánica de Máquinas' },
  { id: 'ets-17', name: 'Instalaciones Eléctricas de Energías Renovables', legacyIds: ['ets-17'] },
  { id: 'gie-4-opt', name: 'Optimización de Sistemas de Energía Eléctrica' },
];
for (const s of GIE_3_LIST) RAW_ENTRIES.push({ ...s, centerId: 'etsia', degree: DEG_GIE, course: 3 });
for (const s of GIE_4_LIST) RAW_ENTRIES.push({ ...s, centerId: 'etsia', degree: DEG_GIE, course: 4 });

// 3. GIEI 3º & 4º
const GIEI_3_LIST: Array<{ id: string; name: string; legacyIds?: string[] }> = [
  { id: 'etsia-3-dib', name: 'Dibujo Industrial' },
  { id: 'giei-3-ampel', name: 'Ampliación de Electrotecnia' },
  { id: 'giei-3-elana', name: 'Electrónica Analógica' },
  { id: 'giei-3-eldig', name: 'Electrónica Digital' },
  { id: 'etsia-3-reg', name: 'Regulación Automática' },
  { id: 'etsia-3-ges', name: 'Gestión de la Producción' },
  { id: 'etsia-3-prl', name: 'Prevención Industrial de Riesgos' },
  { id: 'giei-3-autind', name: 'Automatización Industrial' },
  { id: 'giei-3-elpot', name: 'Electrónica de Potencia' },
  { id: 'giei-3-infind', name: 'Informática Industrial' },
  { id: 'giei-3-instel', name: 'Instrumentación Electrónica' },
];
const GIEI_4_LIST: Array<{ id: string; name: string; legacyIds?: string[] }> = [
  { id: 'etsia-4-proy', name: 'Proyectos de Ingeniería' },
  { id: 'etsia-4-pquim', name: 'Ingeniería de Procesos Químicos' },
  { id: 'etsia-4-termind', name: 'Instalaciones Térmicas Industriales' },
  { id: 'etsia-4-mmaq', name: 'Mecánica de Máquinas' },
  { id: 'giei-4-instelind', name: 'Instalaciones Eléctricas Industriales' },
  { id: 'giei-4-ctrlint', name: 'Sistemas de Control Inteligente' },
  { id: 'giei-4-ctrlav', name: 'Sistemas de Control Avanzado' },
  { id: 'giei-4-com', name: 'Comunicaciones Electrónicas y Procesamiento de Datos' },
  { id: 'giei-4-renov', name: 'Electrónica e Instrumentación en Energías Renovables' },
];
for (const s of GIEI_3_LIST) RAW_ENTRIES.push({ ...s, centerId: 'etsia', degree: DEG_GIEI, course: 3 });
for (const s of GIEI_4_LIST) RAW_ENTRIES.push({ ...s, centerId: 'etsia', degree: DEG_GIEI, course: 4 });

// 4. GITI 3º & 4º
const GITI_3_LIST: Array<{ id: string; name: string; legacyIds?: string[] }> = [
  ...GIM_3_LIST,
  ...GIE_3_LIST.filter((x) => !GIM_3_LIST.some((m) => m.id === x.id)),
  ...GIEI_3_LIST.filter(
    (x) => !GIM_3_LIST.some((m) => m.id === x.id) && !GIE_3_LIST.some((e) => e.id === x.id)
  ),
  { id: 'giti-3-exp1', name: 'Experimentación en Ingeniería Química I' },
  { id: 'giti-3-fund1', name: 'Fundamentos de Ingeniería Química I' },
  { id: 'giti-3-reac1', name: 'Ingeniería de la Reacción Química I' },
  { id: 'giti-3-qind', name: 'Química Industrial' },
  { id: 'giti-3-ctrlq', name: 'Control e Instrumentación de Procesos Químicos' },
  { id: 'giti-3-simq', name: 'Diseño y Simulación de Procesos Químicos' },
  { id: 'giti-3-exp2', name: 'Experimentación en Ingeniería Química II' },
  { id: 'giti-3-sep', name: 'Operaciones de Separación' },
];
const GITI_4_LIST: Array<{ id: string; name: string; legacyIds?: string[] }> = [
  ...GIM_4_LIST,
  ...GIE_4_LIST.filter((x) => !GIM_4_LIST.some((m) => m.id === x.id)),
  ...GIEI_4_LIST.filter(
    (x) => !GIM_4_LIST.some((m) => m.id === x.id) && !GIE_4_LIST.some((e) => e.id === x.id)
  ),
  { id: 'giti-4-petro', name: 'Tecnología del Petróleo y Petroquímica' },
  { id: 'giti-4-cont', name: 'Evaluación y Gestión de la Contaminación Industrial' },
];
for (const s of GITI_3_LIST) RAW_ENTRIES.push({ ...s, centerId: 'etsia', degree: DEG_GITI, course: 3 });
for (const s of GITI_4_LIST) RAW_ENTRIES.push({ ...s, centerId: 'etsia', degree: DEG_GITI, course: 4 });

// 5. ADE (1º–4º)
const ADE_COURSES: Array<{ course: number; items: Array<{ id: string; name: string; legacyIds?: string[] }> }> = [
  {
    course: 1,
    items: [
      { id: 'ade-1-introeco', name: 'Introducción a la Economía de la Empresa' },
      { id: 'ets-18', name: 'Economía', legacyIds: ['ets-18'] },
      { id: 'ade-1-mat', name: 'Matemáticas' },
      { id: 'ade-1-der1', name: 'Derecho Empresarial I' },
      { id: 'ade-1-fin', name: 'Introducción a las Finanzas Empresariales' },
      { id: 'ets-21', name: 'Introducción al Marketing', legacyIds: ['ets-21'] },
      { id: 'ets-19', name: 'Fundamentos de Contabilidad Financiera', legacyIds: ['ets-19'] },
      { id: 'ade-1-hist', name: 'Historia Económica' },
      { id: 'ade-1-est', name: 'Estadística' },
      { id: 'ade-1-micro', name: 'Microeconomía' },
    ],
  },
  {
    course: 2,
    items: [
      { id: 'ade-2-mkt', name: 'Dirección de Marketing' },
      { id: 'ade-2-estav', name: 'Estadística Avanzada' },
      { id: 'ets-20', name: 'Contabilidad Financiera', legacyIds: ['ets-20'] },
      { id: 'ade-2-macro', name: 'Macroeconomía' },
      { id: 'ade-2-der2', name: 'Derecho Empresarial II' },
      { id: 'ade-2-met', name: 'Métodos Cuantitativos para la Toma de Decisiones Empresariales' },
      { id: 'ade-2-dir', name: 'Fundamentos de Dirección de Empresas' },
      { id: 'ade-2-fisc', name: 'Régimen Fiscal' },
      { id: 'ade-2-ent', name: 'Instrumentos para el Análisis del Entorno Económico' },
      { id: 'ade-2-hab', name: 'Habilidades Directivas' },
      { id: 'ade-2-intacc', name: 'International Accounting and Auditing' },
      { id: 'ade-2-intmgr', name: 'International Managerial Skills' },
    ],
  },
  {
    course: 3,
    items: [
      { id: 'ets-22', name: 'Dirección Estratégica I', legacyIds: ['ets-22'] },
      { id: 'ade-3-cges1', name: 'Contabilidad de Gestión I' },
      { id: 'ets-23', name: 'Dirección Financiera I', legacyIds: ['ets-23'] },
      { id: 'ade-3-entm', name: 'Entorno Económico Mundial y Nacional' },
      { id: 'ade-3-rrhh1', name: 'Dirección de Recursos Humanos I' },
      { id: 'ade-3-cges2', name: 'Contabilidad de Gestión II' },
      { id: 'ade-3-est2', name: 'Dirección Estratégica II' },
      { id: 'ade-3-ope1', name: 'Dirección de Operaciones I' },
      { id: 'ade-3-fin2', name: 'Dirección Financiera II' },
      { id: 'ets-24', name: 'Econometría', legacyIds: ['ets-24'] },
      { id: 'ade-3-appecm', name: 'Applied Econometrics for International Business and Economics' },
      { id: 'ade-3-fr', name: 'Francés Aplicado a la Gestión de Empresas' },
      { id: 'ade-3-ing', name: 'Inglés Aplicado a la Gestión de Empresas' },
      { id: 'ade-3-engint', name: 'English for International Business' },
    ],
  },
  {
    course: 4,
    items: [
      { id: 'ade-4-si', name: 'Dirección de Sistemas de Información' },
      { id: 'ade-4-rrhh2', name: 'Dirección de Recursos Humanos II' },
      { id: 'ade-4-ope2', name: 'Dirección de Operaciones II' },
      { id: 'ade-4-inv', name: 'Investigación de Mercados' },
      { id: 'ade-4-proy', name: 'Gestión de Proyectos' },
      { id: 'ade-4-pol', name: 'Teoría y Política Económica' },
      { id: 'ade-4-crea', name: 'Creación de Empresas' },
      { id: 'ade-4-soc', name: 'Sociología' },
      { id: 'ade-4-rsc', name: 'Responsabilidad Social de las Empresas' },
      { id: 'ade-4-fam', name: 'International Management of Family Business' },
    ],
  },
];
for (const c of ADE_COURSES) {
  for (const item of c.items) {
    RAW_ENTRIES.push({ ...item, centerId: 'etsia', degree: DEG_ADE, course: c.course });
  }
}

// 6. GRADO EN DERECHO (1º–4º)
const DERECHO_COURSES: Array<{ course: number; items: Array<{ id: string; name: string; legacyIds?: string[] }> }> = [
  {
    course: 1,
    items: [
      { id: 'der-1', name: 'Derecho Constitucional I', legacyIds: ['der-1'] },
      { id: 'der-2', name: 'Derecho Romano', legacyIds: ['der-2'] },
      { id: 'der-1-hist', name: 'Historia del Derecho' },
      { id: 'der-1-inst', name: 'Instituciones Básicas del Derecho' },
      { id: 'der-3', name: 'Teoría del Derecho', legacyIds: ['der-3'] },
      { id: 'der-4', name: 'Derecho Civil I', legacyIds: ['der-4'] },
      { id: 'der-1-const2', name: 'Derecho Constitucional II', legacyIds: ['der-1'] },
      { id: 'der-1-eco', name: 'Economía' },
      { id: 'der-1-pen', name: 'Introducción al Derecho Penal' },
      { id: 'der-1-hab', name: 'Habilidades Básicas del Jurista' },
      { id: 'der-8', name: 'Derecho Procesal I', legacyIds: ['der-8'] },
    ],
  },
  {
    course: 2,
    items: [
      { id: 'der-6', name: 'Derecho Administrativo I', legacyIds: ['der-6'] },
      { id: 'der-2-civ2', name: 'Derecho Civil II', legacyIds: ['der-4'] },
      { id: 'der-2-const3', name: 'Derecho Constitucional III' },
      { id: 'der-2-intp1', name: 'Derecho Internacional Público I' },
      { id: 'der-5', name: 'Derecho Penal I', legacyIds: ['der-5'] },
      { id: 'der-2-adm2', name: 'Derecho Administrativo II', legacyIds: ['der-6'] },
      { id: 'der-2-fin1', name: 'Derecho Financiero y Tributario I' },
      { id: 'der-2-intp2', name: 'Derecho Internacional Público II' },
      { id: 'der-7', name: 'Derecho Mercantil I', legacyIds: ['der-7'] },
      { id: 'der-2-pen2', name: 'Derecho Penal II', legacyIds: ['der-5'] },
      { id: 'der-2-ue', name: 'Instituciones y Derecho de la Unión Europea' },
    ],
  },
  {
    course: 3,
    items: [
      { id: 'der-3-adm3', name: 'Derecho Administrativo III', legacyIds: ['der-6'] },
      { id: 'der-3-civ3', name: 'Derecho Civil III', legacyIds: ['der-4'] },
      { id: 'der-9', name: 'Derecho del Trabajo I', legacyIds: ['der-9'] },
      { id: 'der-3-fin2', name: 'Derecho Financiero y Tributario II' },
      { id: 'der-3-merc2', name: 'Derecho Mercantil II', legacyIds: ['der-7'] },
      { id: 'der-3-proc2', name: 'Derecho Procesal II', legacyIds: ['der-8'] },
      { id: 'der-3-arg', name: 'Argumentación Jurídica' },
      { id: 'der-3-civ4', name: 'Derecho Civil IV', legacyIds: ['der-4'] },
      { id: 'der-3-trab2', name: 'Derecho del Trabajo II', legacyIds: ['der-9'] },
      { id: 'der-3-ecl', name: 'Derecho Eclesiástico' },
      { id: 'der-3-fin3', name: 'Derecho Financiero y Tributario III' },
      { id: 'der-3-ipr1', name: 'Derecho Internacional Privado I' },
    ],
  },
  {
    course: 4,
    items: [
      { id: 'der-4-adm4', name: 'Derecho Administrativo IV' },
      { id: 'der-4-aut', name: 'Derecho Autonómico' },
      { id: 'der-4-danos', name: 'Derecho de Daños' },
      { id: 'der-4-contciv', name: 'Derecho de la Contratación Civil' },
      { id: 'der-10', name: 'Derecho de la Seguridad Social', legacyIds: ['der-10'] },
      { id: 'der-4-matr', name: 'Derecho Matrimonial Comparado' },
      { id: 'der-4-mercunif', name: 'Derecho Mercantil Uniforme' },
      { id: 'der-4-penemp', name: 'Derecho Penal de la Empresa' },
      { id: 'der-4-penit', name: 'Derecho Penitenciario' },
      { id: 'der-4-tribue', name: 'Derecho Tributario UE' },
      { id: 'der-4-tribemp', name: 'Derecho Tributario Empresarial' },
      { id: 'der-4-histpol', name: 'Historia de las Ideas Políticas' },
      { id: 'der-4-prl', name: 'Prevención de Riesgos y Tutela de Derechos Laborales', legacyIds: ['der-13'] },
      { id: 'der-4-relint', name: 'Relaciones Internacionales' },
      { id: 'der-4-ipr2', name: 'Derecho Internacional Privado II' },
      { id: 'der-4-merc3', name: 'Derecho Mercantil III', legacyIds: ['der-7'] },
      { id: 'der-4-proc3', name: 'Derecho Procesal III', legacyIds: ['der-8'] },
      { id: 'der-4-ing', name: 'Terminología Jurídica Básica en Lengua Inglesa' },
      { id: 'der-4-tfg', name: 'Trabajo Fin de Grado' },
    ],
  },
];
for (const c of DERECHO_COURSES) {
  for (const item of c.items) {
    RAW_ENTRIES.push({ ...item, centerId: 'derecho', degree: DEG_DER, course: c.course });
  }
}

// 7. DOBLE GRADO EN DERECHO Y RELACIONES LABORALES Y RRHH (1º–5º)
const DG_COURSES: Array<{
  course: number;
  items: Array<{ id: string; name: string; legacyIds?: string[]; extraDegrees?: string[] }>;
}> = [
  {
    course: 1,
    items: [
      { id: 'der-2', name: 'Derecho Romano', legacyIds: ['der-2'] },
      { id: 'der-3', name: 'Teoría del Derecho', legacyIds: ['der-3'], extraDegrees: [DEG_RRLL] },
      { id: 'der-1-inst', name: 'Instituciones Básicas del Derecho' },
      { id: 'der-1', name: 'Derecho Constitucional I', legacyIds: ['der-1'], extraDegrees: [DEG_RRLL] },
      { id: 'dg-1-est', name: 'Estadística', extraDegrees: [DEG_RRLL] },
      { id: 'der-4', name: 'Derecho Civil I', legacyIds: ['der-4'] },
      { id: 'der-1-pen', name: 'Introducción al Derecho Penal' },
      { id: 'der-1-const2', name: 'Derecho Constitucional II', legacyIds: ['der-1'] },
      { id: 'der-1-hab', name: 'Habilidades Básicas del Jurista' },
      { id: 'dg-1-teorrll', name: 'Teoría de las Relaciones Laborales', extraDegrees: [DEG_RRLL] },
      { id: 'dg-1-soctrab', name: 'Sociología del Trabajo y del Empleo', extraDegrees: [DEG_RRLL] },
      { id: 'dg-1-admemp', name: 'Administración de Empresas', extraDegrees: [DEG_RRLL] },
      { id: 'der-8', name: 'Derecho Procesal I', legacyIds: ['der-8'] },
    ],
  },
  {
    course: 2,
    items: [
      { id: 'der-2-intp1', name: 'Derecho Internacional Público I' },
      { id: 'der-2-civ2', name: 'Derecho Civil II', legacyIds: ['der-4'] },
      { id: 'der-2-const3', name: 'Derecho Constitucional III' },
      { id: 'der-5', name: 'Derecho Penal I', legacyIds: ['der-5'] },
      { id: 'dg-2-histsoc', name: 'Historia Social y Económica', extraDegrees: [DEG_RRLL] },
      { id: 'dg-2-trab1', name: 'Derecho del Trabajo I (RRLL)', legacyIds: ['der-9'], extraDegrees: [DEG_RRLL] },
      { id: 'der-2-intp2', name: 'Derecho Internacional Público II' },
      { id: 'der-2-ue', name: 'Instituciones y Derecho de la Unión Europea' },
      { id: 'der-2-pen2', name: 'Derecho Penal II', legacyIds: ['der-5'] },
      { id: 'dg-2-tec', name: 'Técnicas de Investigación Social', extraDegrees: [DEG_RRLL] },
      { id: 'dg-2-trab2', name: 'Derecho del Trabajo II (RRLL)', legacyIds: ['der-9'], extraDegrees: [DEG_RRLL] },
      { id: 'dg-2-col', name: 'Derecho Colectivo del Trabajo', extraDegrees: [DEG_RRLL] },
      { id: 'dg-2-ecotrab', name: 'Economía del Trabajo', extraDegrees: [DEG_RRLL] },
    ],
  },
  {
    course: 3,
    items: [
      { id: 'der-6', name: 'Derecho Administrativo I', legacyIds: ['der-6'] },
      { id: 'der-3-proc2', name: 'Derecho Procesal II', legacyIds: ['der-8'] },
      { id: 'der-12', name: 'Organización del Trabajo', legacyIds: ['der-12'], extraDegrees: [DEG_RRLL] },
      { id: 'dg-3-conf', name: 'Gestión del Conflicto', extraDegrees: [DEG_RRLL] },
      { id: 'dg-3-ss1', name: 'Derecho de la Seguridad Social I', legacyIds: ['der-10'], extraDegrees: [DEG_RRLL] },
      { id: 'der-2-adm2', name: 'Derecho Administrativo II', legacyIds: ['der-6'] },
      { id: 'der-2-fin1', name: 'Derecho Financiero y Tributario I' },
      { id: 'der-7', name: 'Derecho Mercantil I', legacyIds: ['der-7'] },
      { id: 'der-11', name: 'Dirección y Gestión de Recursos Humanos', legacyIds: ['der-11'], extraDegrees: [DEG_RRLL] },
      { id: 'dg-3-sistrrll', name: 'Sistemas de Relaciones Laborales', extraDegrees: [DEG_RRLL] },
      { id: 'dg-3-ss2', name: 'Derecho de la Seguridad Social II', legacyIds: ['der-10'], extraDegrees: [DEG_RRLL] },
      { id: 'dg-3-empleo', name: 'Derecho del Empleo', extraDegrees: [DEG_RRLL] },
    ],
  },
  {
    course: 4,
    items: [
      { id: 'der-3-adm3', name: 'Derecho Administrativo III', legacyIds: ['der-6'] },
      { id: 'der-3-civ3', name: 'Derecho Civil III', legacyIds: ['der-4'] },
      { id: 'der-3-fin2', name: 'Derecho Financiero y Tributario II' },
      { id: 'der-3-merc2', name: 'Derecho Mercantil II', legacyIds: ['der-7'] },
      { id: 'der-13', name: 'Régimen Jurídico de la Prevención de Riesgos Laborales', legacyIds: ['der-13'], extraDegrees: [DEG_RRLL] },
      { id: 'dg-4-polsoc', name: 'Políticas Sociolaborales', extraDegrees: [DEG_RRLL] },
      { id: 'der-3-ecl', name: 'Derecho Eclesiástico' },
      { id: 'der-3-civ4', name: 'Derecho Civil IV', legacyIds: ['der-4'] },
      { id: 'der-3-fin3', name: 'Derecho Financiero y Tributario III' },
      { id: 'der-3-ipr1', name: 'Derecho Internacional Privado I' },
      { id: 'der-3-arg', name: 'Argumentación Jurídica' },
      { id: 'dg-4-gesemp', name: 'Análisis de la Gestión Empresarial', extraDegrees: [DEG_RRLL] },
      { id: 'dg-4-saludprl', name: 'Salud Laboral y Técnicas de Prevención de Riesgos Laborales', legacyIds: ['der-13'], extraDegrees: [DEG_RRLL] },
      { id: 'dg-4-dirrrhh', name: 'Dirección Estratégica de Recursos Humanos', extraDegrees: [DEG_RRLL] },
    ],
  },
  {
    course: 5,
    items: [
      { id: 'dg-5-direst', name: 'Dirección Estratégica de la Empresa', extraDegrees: [DEG_RRLL] },
      { id: 'dg-5-aud', name: 'Auditoría de Recursos Humanos', extraDegrees: [DEG_RRLL] },
      { id: 'dg-5-tut1', name: 'Tutela de los Derechos Laborales I', extraDegrees: [DEG_RRLL] },
      { id: 'dg-5-ing', name: 'Inglés para las Relaciones Laborales', extraDegrees: [DEG_RRLL] },
      { id: 'der-4-proc3', name: 'Derecho Procesal III', legacyIds: ['der-8'] },
      { id: 'der-4-merc3', name: 'Derecho Mercantil III', legacyIds: ['der-7'] },
      { id: 'der-4-ipr2', name: 'Derecho Internacional Privado II' },
      { id: 'dg-5-tut2', name: 'Tutela de los Derechos Laborales II', extraDegrees: [DEG_RRLL] },
      { id: 'dg-5-tfgder', name: 'Trabajo Fin de Grado Derecho' },
      { id: 'dg-5-tfgrrll', name: 'Trabajo Fin de Grado RRLL', extraDegrees: [DEG_RRLL] },
    ],
  },
];
for (const c of DG_COURSES) {
  for (const item of c.items) {
    RAW_ENTRIES.push({ ...item, centerId: 'derecho', degree: DEG_DG, course: c.course });
  }
}

// 8. GRADO EN ENFERMERÍA (1º–4º)
const ENF_COURSES: Array<{ course: number; items: Array<{ id: string; name: string; legacyIds?: string[] }> }> = [
  {
    course: 1,
    items: [
      { id: 'enf-1', name: 'Anatomía Humana', legacyIds: ['enf-1'] },
      { id: 'enf-2', name: 'Bioquímica y Biología Molecular', legacyIds: ['enf-2'] },
      { id: 'enf-1-fisio', name: 'Fisiología Humana', legacyIds: ['enf-2'] },
      { id: 'enf-1-psico', name: 'Psicología y Comunicación en Ciencias de la Salud' },
      { id: 'enf-3', name: 'Fundamentos de Enfermería', legacyIds: ['enf-3'] },
      { id: 'enf-5', name: 'Bioestadística e Informática Aplicada', legacyIds: ['enf-5'] },
      { id: 'enf-1-etica', name: 'Historia, Teoría y Ética de la Enfermería' },
      { id: 'enf-1-saludpub', name: 'Salud Pública y Epidemiología' },
    ],
  },
  {
    course: 2,
    items: [
      { id: 'enf-7', name: 'Farmacología Clínica', legacyIds: ['enf-7'] },
      { id: 'enf-6', name: 'Nutrición y Dietética', legacyIds: ['enf-6'] },
      { id: 'enf-4', name: 'Fisiopatología', legacyIds: ['enf-4'] },
      { id: 'enf-8', name: 'Enfermería Clínica I', legacyIds: ['enf-8'] },
      { id: 'enf-2-clin2', name: 'Enfermería Clínica II', legacyIds: ['enf-8'] },
      { id: 'enf-9', name: 'Enfermería Comunitaria I', legacyIds: ['enf-9'] },
      { id: 'enf-2-micr', name: 'Microbiología y Parasitología' },
      { id: 'enf-12', name: 'Prácticum Clínico I', legacyIds: ['enf-12'] },
    ],
  },
  {
    course: 3,
    items: [
      { id: 'enf-10', name: 'Enfermería Materno-Infantil y Adolescencia', legacyIds: ['enf-10'] },
      { id: 'enf-3-saludmen', name: 'Enfermería en Salud Mental' },
      { id: 'enf-3-geria', name: 'Enfermería Gerontológica y Cuidados Paliativos' },
      { id: 'enf-3-com2', name: 'Enfermería Comunitaria II', legacyIds: ['enf-9'] },
      { id: 'enf-3-clin3', name: 'Enfermería Clínica III', legacyIds: ['enf-8'] },
      { id: 'enf-3-inv', name: 'Metodología de la Investigación en Enfermería' },
      { id: 'enf-3-prac2', name: 'Prácticum Clínico II', legacyIds: ['enf-12'] },
    ],
  },
  {
    course: 4,
    items: [
      { id: 'enf-11', name: 'Cuidados Críticos, Urgencias y Emergencias', legacyIds: ['enf-11'] },
      { id: 'enf-4-gest', name: 'Gestión y Administración de los Servicios de Enfermería' },
      { id: 'enf-4-prac3', name: 'Prácticum Clínico III', legacyIds: ['enf-12'] },
      { id: 'enf-4-prac4', name: 'Prácticum Clínico IV', legacyIds: ['enf-12'] },
      { id: 'enf-4-tfg', name: 'Trabajo Fin de Grado (Enfermería)' },
    ],
  },
];
for (const c of ENF_COURSES) {
  for (const item of c.items) {
    RAW_ENTRIES.push({ ...item, centerId: 'enfermeria', degree: DEG_ENF, course: c.course });
  }
}

export const OFFICIAL_SUBJECTS: Subject[] = (() => {
  const byId = new Map<string, Subject>();

  for (const entry of RAW_ENTRIES) {
    const existing = byId.get(entry.id);
    if (!existing) {
      const degrees = [entry.degree, ...(entry.extraDegrees || [])];
      const courseByDegree: Record<string, number> = { [entry.degree]: entry.course };
      byId.set(entry.id, {
        id: entry.id,
        centerId: entry.centerId,
        degrees,
        name: entry.name,
        userId: 'seed-admin',
        status: 'active',
        courseYears: [entry.course],
        courseByDegree,
        legacyIds: entry.legacyIds ? [...entry.legacyIds] : undefined,
        isSeedPreview: true,
      });
    } else {
      const nextDegrees = new Set(existing.degrees);
      nextDegrees.add(entry.degree);
      for (const extra of entry.extraDegrees || []) {
        nextDegrees.add(extra);
      }
      existing.degrees = Array.from(nextDegrees).slice(0, 10);
      existing.courseByDegree = {
        ...(existing.courseByDegree || {}),
        [entry.degree]: entry.course,
      };
      const years = new Set(existing.courseYears || []);
      years.add(entry.course);
      existing.courseYears = Array.from(years).sort((a, b) => a - b);
      if (entry.legacyIds && entry.legacyIds.length > 0) {
        const leg = new Set(existing.legacyIds || []);
        for (const l of entry.legacyIds) leg.add(l);
        existing.legacyIds = Array.from(leg);
      }
    }
  }

  return Array.from(byId.values());
})();

const OFFICIAL_BY_ID = new Map<string, Subject>(OFFICIAL_SUBJECTS.map((s) => [s.id, s]));

const ALL_OFFICIAL_LEGACY_IDS: Set<string> = (() => {
  const set = new Set<string>();
  for (const subj of OFFICIAL_SUBJECTS) {
    for (const leg of subj.legacyIds || []) {
      set.add(leg);
    }
  }
  return set;
})();

export function normalizeCatalogText(raw?: string | null): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function isOfficialCatalogSubjectId(subjectId?: string | null): boolean {
  if (!subjectId) return false;
  return OFFICIAL_BY_ID.has(subjectId);
}

/**
 * Merges live Firestore subjects with the full official Campus Bahía de Algeciras catalog:
 * - Official subjects are available unless explicitly hidden/withdrawn by a moderator
 *   (tracked via /appSettings/hiddenSubjects for non-moderators and status === 'archived'
 *   on live Firestore documents for moderators).
 * - Legacy pre-catalog IDs (e.g., old 'der-4' or 'ets-19') are folded into their official
 *   equivalents instead of producing duplicate cards, while preserving every linked review/note.
 * - Custom user-added subjects (created via "+ Añadir asignatura") are preserved cleanly.
 */
export function mergeWithOfficialCatalog(
  liveSubjects: Subject[],
  hiddenOfficialIds: string[] = []
): Subject[] {
  const liveById = new Map(liveSubjects.map((s) => [s.id, s]));
  const hiddenSet = new Set(hiddenOfficialIds);

  const mergedOfficial: Subject[] = [];
  for (const official of OFFICIAL_SUBJECTS) {
    const liveMatch = liveById.get(official.id);
    if (liveMatch) {
      mergedOfficial.push({
        ...official,
        ...liveMatch,
        courseYears:
          Array.isArray(liveMatch.courseYears) && liveMatch.courseYears.length > 0
            ? liveMatch.courseYears
            : official.courseYears,
        courseByDegree: official.courseByDegree,
        legacyIds: official.legacyIds,
        userId: liveMatch.userId || official.userId,
        status: liveMatch.status || 'active',
        isSeedPreview: false,
      });
      continue;
    }
    if (hiddenSet.has(official.id)) {
      // Withdrawn or deleted by moderator — never re-inject for students/visitors
      continue;
    }
    mergedOfficial.push(official);
  }

  const customLive: Subject[] = [];
  for (const live of liveSubjects) {
    if (OFFICIAL_BY_ID.has(live.id)) continue;
    // Skip obsolete reduced-catalog documents that are superseded by official subjects via legacyIds
    if (ALL_OFFICIAL_LEGACY_IDS.has(live.id)) continue;
    customLive.push({
      ...live,
      isSeedPreview: false,
    });
  }

  return [...mergedOfficial, ...customLive];
}

export function getSubjectCourseYearsForDegree(subject: Subject, degreeFilter: string): number[] {
  if (degreeFilter !== 'Todos' && subject.courseByDegree?.[degreeFilter]) {
    return [subject.courseByDegree[degreeFilter]];
  }
  if (Array.isArray(subject.courseYears) && subject.courseYears.length > 0) {
    return subject.courseYears;
  }
  return [];
}

export function formatSubjectCoursesLabel(subject: Subject, degreeFilter = 'Todos'): string {
  const years = getSubjectCourseYearsForDegree(subject, degreeFilter);
  if (years.length === 0) return '';
  return years.map((y) => `${y}º`).join(' / ');
}

export function getSubjectMatchingIds(subject: Subject): string[] {
  if (!subject.legacyIds || subject.legacyIds.length === 0) {
    return [subject.id];
  }
  return Array.from(new Set([subject.id, ...subject.legacyIds]));
}

export function matchesSubjectId(subject: Subject, candidateSubjectId?: string | null): boolean {
  if (!candidateSubjectId) return false;
  if (subject.id === candidateSubjectId) return true;
  return Boolean(subject.legacyIds && subject.legacyIds.includes(candidateSubjectId));
}

export function noteMatchesSubject(
  note: { subjectId?: string | null; subjectIds?: string[] },
  subject: Subject
): boolean {
  if (matchesSubjectId(subject, note.subjectId)) return true;
  if (Array.isArray(note.subjectIds) && note.subjectIds.length > 0) {
    return note.subjectIds.some((id) => matchesSubjectId(subject, id));
  }
  return false;
}

export function getNoteActiveSubjects(
  note: { subjectId?: string | null; subjectIds?: string[] },
  subjects: Subject[],
  excludeSubjectId?: string
): Subject[] {
  return subjects.filter(
    (s) =>
      s.status === 'active' &&
      s.id !== excludeSubjectId &&
      noteMatchesSubject(note, s)
  );
}

export function isNoteLinkedToActiveSubject(
  note: { subjectId?: string | null; subjectIds?: string[] },
  subjects: Subject[]
): boolean {
  return getNoteActiveSubjects(note, subjects).length > 0;
}

export function isReviewLinkedToActiveSubject(
  review: { subjectId?: string | null },
  subjects: Subject[]
): boolean {
  if (!review.subjectId) return false;
  return subjects.some((s) => s.status === 'active' && matchesSubjectId(s, review.subjectId));
}

export function findSubjectByIdOrLegacy(
  subjects: Subject[],
  subjectId?: string | null
): Subject | undefined {
  if (!subjectId) return undefined;
  return (
    subjects.find((s) => s.id === subjectId) ||
    subjects.find((s) => Boolean(s.legacyIds && s.legacyIds.includes(subjectId)))
  );
}
