export type ConvocatoriaKey = 'dic' | 'feb' | 'jun' | 'sep';

export const CONVOCATORIA_LABELS: Record<ConvocatoriaKey, string> = {
  dic: 'Diciembre 2026',
  feb: 'Enero/Febrero 2027',
  jun: 'Junio 2027',
  sep: 'Septiembre 2027',
};

export const CONVOCATORIA_SHORT_LABELS: Record<ConvocatoriaKey, string> = {
  dic: 'Diciembre',
  feb: 'Febrero',
  jun: 'Junio',
  sep: 'Septiembre',
};

export interface NursingConvocatoriaPeriod {
  key: ConvocatoriaKey;
  label: string;
  rangeLabel: string;
  startDate: string;
  endDate: string;
}

export const NURSING_CONVOCATORIA_PERIODS: NursingConvocatoriaPeriod[] = [
  {
    key: 'dic',
    label: 'Extraordinaria Diciembre 2026',
    rangeLabel: '01/12/26 al 11/12/26',
    startDate: '2026-12-01',
    endDate: '2026-12-11',
  },
  {
    key: 'feb',
    label: 'Febrero 2027',
    rangeLabel: '18/01/27 al 12/02/27',
    startDate: '2027-01-18',
    endDate: '2027-02-12',
  },
  {
    key: 'jun',
    label: 'Junio 2027',
    rangeLabel: '01/06/27 al 18/06/27',
    startDate: '2027-06-01',
    endDate: '2027-06-18',
  },
  {
    key: 'sep',
    label: 'Septiembre 2027',
    rangeLabel: '01/09/27 al 14/09/27',
    startDate: '2027-09-01',
    endDate: '2027-09-14',
  },
];

export interface OfficialExamSchedule {
  convocatoria: ConvocatoriaKey;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  dateDisplay: string;
  time?: string;
  aula?: string;
}

export interface CatalogSubject {
  id: string;
  name: string;
  year: number;
  courseLabel: string;
  exams: OfficialExamSchedule[];
  isCustomDateDegree?: boolean;
}

export interface CatalogCourseGroup {
  year: number;
  label: string;
  subjects: CatalogSubject[];
}

export interface DegreeExamCatalog {
  key: string;
  degreeLabel: string;
  isNursing: boolean;
  note?: string;
  courses: CatalogCourseGroup[];
}

export interface CustomSubjectExamEntry {
  date: string; // YYYY-MM-DD
  time?: string;
  aula?: string;
}

export type CustomExamDatesMap = Record<
  string,
  Partial<Record<ConvocatoriaKey, CustomSubjectExamEntry>>
>;

export interface CalendarExamEntry {
  subjectId: string;
  subjectName: string;
  courseLabel: string;
  convocatoria: ConvocatoriaKey;
  convocatoriaLabel: string;
  startDate: string;
  endDate: string;
  dateDisplay: string;
  time?: string;
  aula?: string;
  isCustom?: boolean;
}

function parseExamSpec(convocatoria: ConvocatoriaKey, spec: string): OfficialExamSchedule {
  const clean = spec.trim();
  // Format examples:
  // "10/12/26 09:00"
  // "01/12/26 09:00 (Aula A 2.3)"
  // "09/12/26"
  // "15-17/12/26"
  const aulaMatch = /\(([^)]+)\)/.exec(clean);
  const aula = aulaMatch ? aulaMatch[1].trim() : undefined;
  const withoutAula = clean.replace(/\([^)]+\)/g, '').trim();

  const timeMatch = /\b(\d{2}:\d{2})\b/.exec(withoutAula);
  const time = timeMatch ? timeMatch[1] : undefined;
  const datePart = withoutAula.replace(/\b\d{2}:\d{2}\b/, '').trim();

  const rangeMatch = /^(\d{2})-(\d{2})\/(\d{2})\/(\d{2})$/.exec(datePart);
  if (rangeMatch) {
    const [, d1, d2, mm, yy] = rangeMatch;
    const year = `20${yy}`;
    return {
      convocatoria,
      startDate: `${year}-${mm}-${d1}`,
      endDate: `${year}-${mm}-${d2}`,
      dateDisplay: `${d1}-${d2}/${mm}/${yy}`,
      time,
      aula,
    };
  }

  const singleMatch = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(datePart);
  if (singleMatch) {
    const [, dd, mm, yy] = singleMatch;
    const iso = `20${yy}-${mm}-${dd}`;
    return {
      convocatoria,
      startDate: iso,
      endDate: iso,
      dateDisplay: `${dd}/${mm}/${yy}`,
      time,
      aula,
    };
  }

  return {
    convocatoria,
    startDate: '',
    endDate: '',
    dateDisplay: clean,
    time,
    aula,
  };
}

function makeSubj(
  id: string,
  year: number,
  name: string,
  specs: Partial<Record<ConvocatoriaKey, string>>,
  courseLabel?: string
): CatalogSubject {
  const order: ConvocatoriaKey[] = ['dic', 'feb', 'jun', 'sep'];
  const exams: OfficialExamSchedule[] = [];
  for (const key of order) {
    const raw = specs[key];
    if (raw) {
      exams.push(parseExamSpec(key, raw));
    }
  }
  return {
    id,
    name,
    year,
    courseLabel: courseLabel || `${year}º Curso`,
    exams,
  };
}

function makeNursingSubj(id: string, year: number, name: string): CatalogSubject {
  return {
    id,
    name,
    year,
    courseLabel: `${year}º Curso`,
    exams: [],
    isCustomDateDegree: true,
  };
}

// =========================================================================
// A) ETSIA - ASIGNATURAS COMUNES 1º Y 2º (GIM, GIE, GIEI, GITI)
// =========================================================================
const ETSIA_COMMON_1: CatalogSubject[] = [
  makeSubj('etsia-1-calc', 1, 'Cálculo', {
    dic: '10/12/26 09:00',
    feb: '22/01/27 09:00',
    jun: '07/06/27 09:00',
    sep: '01/09/27 09:00',
  }),
  makeSubj('etsia-1-alg', 1, 'Álgebra y Geometría', {
    dic: '03/12/26 09:00',
    feb: '01/02/27 09:00',
    jun: '31/05/27 09:00',
    sep: '07/09/27 09:00',
  }),
  makeSubj('etsia-1-fis1', 1, 'Física I', {
    dic: '11/12/26 09:00',
    feb: '20/01/27 09:00',
    jun: '03/06/27 09:00',
    sep: '02/09/27 09:00',
  }),
  makeSubj('etsia-1-dao', 1, 'Expresión Gráfica y DAO', {
    dic: '09/12/26 09:00',
    feb: '26/01/27 09:00',
    jun: '10/06/27 09:00',
    sep: '03/09/27 09:00',
  }),
  makeSubj('etsia-1-inf', 1, 'Fundamentos de Informática', {
    dic: '01/12/26 09:00 (Aula A 2.3)',
    feb: '18/01/27 09:00',
    jun: '04/06/27 09:00',
    sep: '10/09/27 09:00',
  }),
  makeSubj('etsia-1-fis2', 1, 'Física II', {
    dic: '30/11/26 09:00',
    feb: '25/01/27 09:00',
    jun: '09/06/27 09:00',
    sep: '08/09/27 09:00',
  }),
  makeSubj('etsia-1-est', 1, 'Estadística', {
    dic: '02/12/26 09:00',
    feb: '19/01/27 09:00',
    jun: '02/06/27 09:00',
    sep: '09/09/27 09:00',
  }),
  makeSubj('etsia-1-org', 1, 'Organización y Gestión de Empresas', {
    dic: '10/12/26 09:00 (Aula A 1.5)',
    feb: '27/01/27 09:00',
    jun: '11/06/27 09:00',
    sep: '02/09/27 09:00',
  }),
  makeSubj('etsia-1-mat', 1, 'Ciencia e Ingeniería de los Materiales', {
    dic: '11/12/26 09:00',
    feb: '21/01/27 09:00',
    jun: '08/06/27 09:00',
    sep: '01/09/27 09:00',
  }),
  makeSubj('etsia-1-quim', 1, 'Química', {
    dic: '04/12/26 09:00',
    feb: '29/01/27 09:00',
    jun: '01/06/27 09:00',
    sep: '06/09/27 09:00',
  }),
];

const ETSIA_COMMON_2: CatalogSubject[] = [
  makeSubj('etsia-2-amat', 2, 'Ampliación de Matemáticas', {
    dic: '03/12/26 09:00 (Aula A 2.3)',
    feb: '27/01/27 09:00',
    jun: '11/06/27 09:00',
    sep: '07/09/27 09:00',
  }),
  makeSubj('etsia-2-erm', 2, 'Elasticidad y Resistencia de Materiales', {
    dic: '30/11/26 09:00',
    feb: '29/01/27 09:00',
    jun: '01/06/27 09:00',
    sep: '08/09/27 09:00',
  }),
  makeSubj('etsia-2-amb', 2, 'Tecnología Ambiental', {
    dic: '02/12/26 09:00',
    feb: '19/01/27 09:00',
    jun: '02/06/27 09:00',
    sep: '09/09/27 09:00',
  }),
  makeSubj('etsia-2-tmm', 2, 'Teoría de Mecanismos y Máquinas', {
    dic: '11/12/26 09:00 (Aula A 2.3)',
    feb: '25/01/27 09:00',
    jun: '09/06/27 09:00',
    sep: '02/09/27 09:00',
  }),
  makeSubj('etsia-2-term', 2, 'Termotecnia', {
    dic: '04/12/26 09:00',
    feb: '22/01/27 09:00',
    jun: '07/06/27 09:00',
    sep: '06/09/27 09:00',
  }),
  makeSubj('etsia-2-aut', 2, 'Automática', {
    dic: '30/11/26 09:00',
    feb: '26/01/27 09:00',
    jun: '10/06/27 09:00',
    sep: '08/09/27 09:00',
  }),
  makeSubj('etsia-2-elec', 2, 'Electrónica', {
    dic: '10/12/26 09:00',
    feb: '20/01/27 09:00',
    jun: '03/06/27 09:00',
    sep: '01/09/27 09:00',
  }),
  makeSubj('etsia-2-etec', 2, 'Electrotecnia', {
    dic: '09/12/26 09:00',
    feb: '21/01/27 09:00',
    jun: '08/06/27 09:00',
    sep: '03/09/27 09:00',
  }),
  makeSubj('etsia-2-fab', 2, 'Ingeniería de Fabricación', {
    dic: '03/12/26 09:00',
    feb: '01/02/27 09:00',
    jun: '31/05/27 09:00',
    sep: '07/09/27 09:00',
  }),
  makeSubj('etsia-2-flu', 2, 'Mecánica de Fluidos', {
    dic: '01/12/26 09:00 (Aula A 1.5)',
    feb: '18/01/27 09:00',
    jun: '04/06/27 09:00',
    sep: '10/09/27 09:00',
  }),
];

// ETSIA 3º y 4º compartidas con fechas idénticas entre ramas
const ETSIA_3_DIBUJO = makeSubj('etsia-3-dib', 3, 'Dibujo Industrial', {
  dic: '02/12/26 16:00',
  feb: '26/01/27 16:00',
  jun: '10/06/27 16:00',
  sep: '09/09/27 16:00',
});
const ETSIA_3_GESTION = makeSubj('etsia-3-ges', 3, 'Gestión de la Producción', {
  dic: '11/12/26 16:00',
  feb: '19/01/27 16:00',
  jun: '02/06/27 16:00',
  sep: '02/09/27 16:00',
});
const ETSIA_3_PRL = makeSubj('etsia-3-prl', 3, 'Prevención Industrial de Riesgos', {
  dic: '03/12/26 16:00',
  feb: '18/01/27 16:00',
  jun: '04/06/27 16:00',
  sep: '07/09/27 16:00',
});
const ETSIA_4_PROYECTOS = makeSubj('etsia-4-proy', 4, 'Proyectos de Ingeniería', {
  dic: '11/12/26 16:00',
  feb: '18/01/27 16:00',
  jun: '04/06/27 16:00',
  sep: '02/09/27 16:00',
});
const ETSIA_4_PROQUIM = makeSubj('etsia-4-pquim', 4, 'Ingeniería de Procesos Químicos', {
  dic: '03/12/26 16:00',
  feb: '26/01/27 16:00',
  jun: '10/06/27 16:00',
  sep: '07/09/27 16:00',
});
const ETSIA_4_MECMAQ = makeSubj('etsia-4-mmaq', 4, 'Mecánica de Máquinas', {
  dic: '01/12/26 16:00',
  feb: '01/02/27 16:00',
  jun: '31/05/27 16:00',
  sep: '10/09/27 16:00',
});

// GIM (Ingeniería Mecánica) 3º & 4º
const GIM_3: CatalogSubject[] = [
  ETSIA_3_DIBUJO,
  makeSubj('gim-3-erm2', 3, 'Elasticidad y Resistencia de Materiales II', {
    dic: '09/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
  makeSubj('gim-3-flumec', 3, 'Ingeniería Fluidomecánica', {
    dic: '30/11/26 16:00 (Aula A 2.3)',
    feb: '29/01/27 16:00',
    jun: '01/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
  makeSubj('gim-3-term', 3, 'Ingeniería Térmica', {
    dic: '01/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '07/06/27 16:00',
    sep: '10/09/27 16:00',
  }),
  makeSubj('gim-3-mat', 3, 'Ingeniería y Tecnología de los Materiales', {
    dic: '04/12/26 16:00',
    feb: '20/01/27 16:00',
    jun: '03/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
  ETSIA_3_GESTION,
  ETSIA_3_PRL,
  makeSubj('gim-3-estruc', 3, 'Cálculo y Diseño de Estructuras', {
    dic: '10/12/26 16:00',
    feb: '25/01/27 16:00',
    jun: '09/06/27 16:00',
    sep: '01/09/27 16:00',
  }),
  makeSubj('gim-3-maq', 3, 'Cálculo, Construcción y Ensayo de Máquinas', {
    dic: '04/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
  makeSubj('gim-3-graf', 3, 'Ingeniería Gráfica', {
    dic: '01/12/26 16:00',
    feb: '01/02/27 16:00',
    jun: '31/05/27 16:00',
    sep: '10/09/27 16:00',
  }),
  makeSubj('gim-3-tfab', 3, 'Tecnologías de Fabricación', {
    dic: '09/12/26 16:00',
    feb: '27/01/27 16:00',
    jun: '11/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
];

const GIM_4: CatalogSubject[] = [
  ETSIA_4_PROYECTOS,
  ETSIA_4_PROQUIM,
  makeSubj('gim-4-tecel', 4, 'Tecnología Eléctrica', {
    dic: '02/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '09/09/27 16:00',
  }),
  makeSubj('gim-4-inst', 4, 'Instrumentación Electrónica y Medida', {
    dic: '10/12/26 16:00',
    feb: '25/01/27 16:00',
    jun: '09/06/27 16:00',
    sep: '01/09/27 16:00',
  }),
  makeSubj('gim-4-ctrl', 4, 'Ingeniería de Control', {
    dic: '01/12/26 16:00',
    feb: '01/02/27 16:00',
    jun: '31/05/27 16:00',
    sep: '10/09/27 16:00',
  }),
  makeSubj('gim-4-estmet', 4, 'Diseño de Estructuras Metálicas', {
    dic: '04/12/26 16:00',
    feb: '20/01/27 16:00',
    jun: '03/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
  makeSubj('gim-4-calidad', 4, 'Control de Calidad en Procesos de Fabricación', {
    dic: '03/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '07/06/27 16:00',
    sep: '07/09/27 16:00',
  }),
  makeSubj('gim-4-sold', 4, 'Tecnología de la Soldadura', {
    dic: '30/11/26 16:00',
    feb: '29/01/27 16:00',
    jun: '01/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
  makeSubj('gim-4-genterm', 4, 'Generación de Energía Térmica', {
    dic: '09/12/26 16:00',
    feb: '27/01/27 16:00',
    jun: '11/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
];

// GIE (Ingeniería Eléctrica) 3º & 4º
const GIE_3: CatalogSubject[] = [
  ETSIA_3_DIBUJO,
  makeSubj('gie-3-instel', 3, 'Instalaciones Eléctricas', {
    dic: '10/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '01/09/27 16:00',
  }),
  makeSubj('gie-3-maqel', 3, 'Máquinas Eléctricas', {
    dic: '30/11/26 16:00',
    feb: '29/01/27 16:00',
    jun: '01/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
  makeSubj('gie-3-reg', 3, 'Regulación Automática', {
    dic: '09/12/26 16:00',
    feb: '20/01/27 16:00',
    jun: '03/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
  makeSubj('gie-3-pot', 3, 'Sistemas Electrónicos de Potencia', {
    dic: '30/11/26 16:00',
    feb: '22/01/27 16:00',
    jun: '07/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
  ETSIA_3_GESTION,
  ETSIA_3_PRL,
  makeSubj('gie-3-acc', 3, 'Accionamientos Eléctricos', {
    dic: '01/12/26 16:00',
    feb: '01/02/27 16:00',
    jun: '31/05/27 16:00',
    sep: '10/09/27 16:00',
  }),
  makeSubj('gie-3-centel', 3, 'Centrales Eléctricas (Parte Ing. Eléctrica)', {
    dic: '10/12/26 16:00',
    feb: '27/01/27 16:00',
    jun: '11/06/27 16:00',
    sep: '01/09/27 16:00',
  }),
  makeSubj('gie-3-centmmt', 3, 'Centrales Eléctricas (Parte MMT)', {
    dic: '09/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '07/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
  makeSubj('gie-3-lin', 3, 'Líneas y Redes Eléctricas', {
    dic: '04/12/26 16:00',
    feb: '25/01/27 16:00',
    jun: '09/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
];

const GIE_4: CatalogSubject[] = [
  ETSIA_4_PROYECTOS,
  makeSubj('gie-4-estind', 4, 'Estructuras e Instalaciones Industriales', {
    dic: '30/11/26 16:00',
    feb: '20/01/27 16:00',
    jun: '02/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
  ETSIA_4_PROQUIM,
  makeSubj('gie-4-termind', 4, 'Instalaciones Térmicas Industriales', {
    dic: '09/12/26 16:00',
    feb: '27/01/27 16:00',
    jun: '11/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
  ETSIA_4_MECMAQ,
  makeSubj('gie-4-renov', 4, 'Instalaciones Eléctricas de Energías Renovables', {
    dic: '04/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '03/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
  makeSubj('gie-4-opt', 4, 'Optimización de Sistemas de Energía Eléctrica', {
    dic: '02/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '09/09/27 16:00',
  }),
];

// GIEI (Ingeniería Electrónica Industrial) 3º & 4º
const GIEI_3: CatalogSubject[] = [
  ETSIA_3_DIBUJO,
  makeSubj('giei-3-ampel', 3, 'Ampliación de Electrotecnia', {
    dic: '10/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '01/09/27 16:00',
  }),
  makeSubj('giei-3-elana', 3, 'Electrónica Analógica', {
    dic: '30/11/26 16:00',
    feb: '20/01/27 16:00',
    jun: '03/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
  makeSubj('giei-3-eldig', 3, 'Electrónica Digital', {
    dic: '04/12/26 16:00',
    feb: '29/01/27 16:00',
    jun: '01/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
  makeSubj('giei-3-reg', 3, 'Regulación Automática', {
    dic: '01/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '07/06/27 16:00',
    sep: '10/09/27 16:00',
  }),
  ETSIA_3_GESTION,
  ETSIA_3_PRL,
  makeSubj('giei-3-autind', 3, 'Automatización Industrial', {
    dic: '01/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '07/06/27 16:00',
    sep: '10/09/27 16:00',
  }),
  makeSubj('giei-3-elpot', 3, 'Electrónica de Potencia', {
    dic: '09/12/26 16:00 (Aula A 2.3)',
    feb: '27/01/27 16:00',
    jun: '11/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
  makeSubj('giei-3-infind', 3, 'Informática Industrial', {
    dic: '30/11/26 16:00',
    feb: '25/01/27 16:00',
    jun: '09/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
  makeSubj('giei-3-instel', 3, 'Instrumentación Electrónica', {
    dic: '04/12/26 16:00',
    feb: '01/02/27 16:00',
    jun: '31/05/27 16:00',
    sep: '06/09/27 16:00',
  }),
];

const GIEI_4: CatalogSubject[] = [
  ETSIA_4_PROYECTOS,
  ETSIA_4_PROQUIM,
  makeSubj('giei-4-termind', 4, 'Instalaciones Térmicas Industriales', {
    dic: '09/12/26 16:00 (Aula A 2.3)',
    feb: '27/01/27 16:00',
    jun: '11/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
  ETSIA_4_MECMAQ,
  makeSubj('giei-4-instelind', 4, 'Instalaciones Eléctricas Industriales', {
    dic: '02/12/26 16:00',
    feb: '19/01/27 16:00',
    jun: '02/06/27 16:00',
    sep: '09/09/27 16:00',
  }),
  makeSubj('giei-4-ctrlint', 4, 'Sistemas de Control Inteligente', {
    dic: '04/12/26 16:00',
    feb: '20/01/27 16:00',
    jun: '03/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
  makeSubj('giei-4-ctrlav', 4, 'Sistemas de Control Avanzado', {
    dic: '02/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '09/09/27 16:00',
  }),
  makeSubj('giei-4-com', 4, 'Comunicaciones Electrónicas y Proc. Datos', {
    dic: '03/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '07/06/27 16:00',
    sep: '07/09/27 16:00',
  }),
  makeSubj('giei-4-renov', 4, 'Electrónica e Inst. en Energías Renovables', {
    dic: '30/11/26 16:00',
    feb: '29/01/27 16:00',
    jun: '01/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
];

// GITI mención Química Industrial
const GITI_QUIM_3: CatalogSubject[] = [
  makeSubj('giti-3-exp1', 3, 'Experimentación en Ingeniería Química I', {
    dic: '30/11/26 16:00',
    feb: '29/01/27 16:00',
    jun: '01/06/27 16:00',
    sep: '08/09/27 16:00',
  }),
  makeSubj('giti-3-fund1', 3, 'Fundamentos de Ingeniería Química I', {
    dic: '01/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '07/06/27 16:00',
    sep: '10/09/27 16:00',
  }),
  makeSubj('giti-3-reac1', 3, 'Ingeniería de la Reacción Química I', {
    dic: '04/12/26 16:00',
    feb: '20/01/27 16:00',
    jun: '03/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
  makeSubj('giti-3-qind', 3, 'Química Industrial', {
    dic: '10/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '01/09/27 16:00',
  }),
  makeSubj('giti-3-ctrlq', 3, 'Control e Instrumentación de Procesos Químicos', {
    dic: '10/12/26 16:00',
    feb: '25/01/27 16:00',
    jun: '09/06/27 16:00',
    sep: '01/09/27 16:00',
  }),
  makeSubj('giti-3-simq', 3, 'Diseño y Simulación de Procesos Químicos', {
    dic: '04/12/26 16:00',
    feb: '01/02/27 16:00',
    jun: '31/05/27 16:00',
    sep: '06/09/27 16:00',
  }),
  makeSubj('giti-3-exp2', 3, 'Experimentación en Ingeniería Química II', {
    dic: '09/12/26 16:00',
    feb: '27/01/27 16:00',
    jun: '11/06/27 16:00',
    sep: '03/09/27 16:00',
  }),
  makeSubj('giti-3-sep', 3, 'Operaciones de Separación', {
    dic: '02/12/26 16:00',
    feb: '26/01/27 16:00',
    jun: '10/06/27 16:00',
    sep: '09/09/27 16:00',
  }),
];

const GITI_QUIM_4: CatalogSubject[] = [
  makeSubj('giti-4-petro', 4, 'Tecnología del Petróleo y Petroquímica', {
    dic: '04/12/26 16:00',
    feb: '21/01/27 16:00',
    jun: '03/06/27 16:00',
    sep: '06/09/27 16:00',
  }),
  makeSubj('giti-4-cont', 4, 'Evaluación y Gestión de la Contaminación Industrial', {
    dic: '02/12/26 16:00',
    feb: '22/01/27 16:00',
    jun: '08/06/27 16:00',
    sep: '09/09/27 16:00',
  }),
];

function buildGiti3(): CatalogSubject[] {
  // Incluye todas las de 3º de GIM, GIE y GIEI más Química Industrial, evitando duplicados exactos.
  const list: CatalogSubject[] = [];
  const seen = new Set<string>();
  const add = (s: CatalogSubject, suffix?: string) => {
    const finalSubj = suffix ? { ...s, name: `${s.name} (${suffix})` } : s;
    if (!seen.has(finalSubj.id)) {
      seen.add(finalSubj.id);
      list.push(finalSubj);
    }
  };
  for (const s of GIM_3) add(s);
  for (const s of GIE_3) {
    if (s.id === 'gie-3-reg') add(s, 'Mención Eléctrica');
    else add(s);
  }
  for (const s of GIEI_3) {
    if (s.id === 'giei-3-reg') add(s, 'Mención Electrónica');
    else add(s);
  }
  for (const s of GITI_QUIM_3) add(s);
  return list;
}

function buildGiti4(): CatalogSubject[] {
  const list: CatalogSubject[] = [];
  const seen = new Set<string>();
  const add = (s: CatalogSubject, suffix?: string) => {
    const finalSubj = suffix ? { ...s, name: `${s.name} (${suffix})` } : s;
    if (!seen.has(finalSubj.id)) {
      seen.add(finalSubj.id);
      list.push(finalSubj);
    }
  };
  for (const s of GIM_4) add(s);
  for (const s of GIE_4) {
    if (s.id === 'gie-4-termind') add(s, 'Mención Eléctrica');
    else add(s);
  }
  for (const s of GIEI_4) {
    if (s.id === 'giei-4-termind') add(s, 'Mención Electrónica');
    else add(s);
  }
  for (const s of GITI_QUIM_4) add(s);
  return list;
}

// =========================================================================
// B) GRADO EN ADMINISTRACIÓN Y DIRECCIÓN DE EMPRESAS (ADE)
// =========================================================================
const ADE_1: CatalogSubject[] = [
  makeSubj('ade-1-introeco', 1, 'Introducción a la Economía de la Empresa', {
    dic: '09/12/26',
    feb: '03/02/27',
    jun: '08/06/27',
    sep: '03/09/27',
  }),
  makeSubj('ade-1-eco', 1, 'Economía', {
    dic: '10/12/26',
    feb: '29/01/27',
    jun: '03/06/27',
    sep: '06/09/27',
  }),
  makeSubj('ade-1-mat', 1, 'Matemáticas', {
    dic: '11/12/26',
    feb: '22/01/27',
    jun: '31/05/27',
    sep: '08/09/27',
  }),
  makeSubj('ade-1-der1', 1, 'Derecho Empresarial I', {
    dic: '03/12/26',
    feb: '01/02/27',
    jun: '28/05/27',
    sep: '10/09/27',
  }),
  makeSubj('ade-1-fin', 1, 'Introducción a las Finanzas Empresariales', {
    dic: '03/12/26',
    feb: '18/01/27',
    jun: '26/05/27',
    sep: '02/09/27',
  }),
  makeSubj('ade-1-mkt', 1, 'Introducción al Marketing', {
    dic: '02/12/26',
    feb: '20/01/27',
    jun: '25/05/27',
    sep: '13/09/27',
  }),
  makeSubj('ade-1-cont', 1, 'Fundamentos de Contabilidad Financiera', {
    dic: '30/11/26',
    feb: '02/02/27',
    jun: '04/06/27',
    sep: '14/09/27',
  }),
  makeSubj('ade-1-hist', 1, 'Historia Económica', {
    dic: '10/12/26',
    feb: '19/01/27',
    jun: '09/06/27',
    sep: '09/09/27',
  }),
  makeSubj('ade-1-est', 1, 'Estadística', {
    dic: '30/11/26',
    feb: '25/01/27',
    jun: '27/05/27',
    sep: '07/09/27',
  }),
  makeSubj('ade-1-micro', 1, 'Microeconomía', {
    dic: '01/12/26',
    feb: '26/01/27',
    jun: '07/06/27',
    sep: '01/09/27',
  }),
];

const ADE_2: CatalogSubject[] = [
  makeSubj('ade-2-mkt', 2, 'Dirección de Marketing', {
    dic: '10/12/26',
    feb: '25/01/27',
    jun: '08/06/27',
    sep: '07/09/27',
  }),
  makeSubj('ade-2-estav', 2, 'Estadística Avanzada', {
    dic: '30/11/26',
    feb: '27/01/27',
    jun: '02/06/27',
    sep: '14/09/27',
  }),
  makeSubj('ade-2-cont', 2, 'Contabilidad Financiera', {
    dic: '10/12/26',
    feb: '03/02/27',
    jun: '26/05/27',
    sep: '06/09/27',
  }),
  makeSubj('ade-2-macro', 2, 'Macroeconomía', {
    dic: '01/12/26',
    feb: '19/01/27',
    jun: '24/05/27',
    sep: '02/09/27',
  }),
  makeSubj('ade-2-der2', 2, 'Derecho Empresarial II', {
    dic: '11/12/26',
    feb: '29/01/27',
    jun: '04/06/27',
    sep: '10/09/27',
  }),
  makeSubj('ade-2-met', 2, 'Métodos Cuantitativos para la Toma de Decisiones', {
    dic: '02/12/26',
    feb: '21/01/27',
    jun: '28/05/27',
    sep: '13/09/27',
  }),
  makeSubj('ade-2-dir', 2, 'Fundamentos de Dirección de Empresas', {
    dic: '09/12/26',
    feb: '18/01/27',
    jun: '27/05/27',
    sep: '03/09/27',
  }),
  makeSubj('ade-2-fisc', 2, 'Régimen Fiscal', {
    dic: '03/12/26',
    feb: '26/01/27',
    jun: '03/06/27',
    sep: '08/09/27',
  }),
  makeSubj('ade-2-ent', 2, 'Instrumentos para el Análisis del Entorno Económico', {
    dic: '03/12/26',
    feb: '01/02/27',
    jun: '09/06/27',
    sep: '01/09/27',
  }),
  makeSubj('ade-2-hab', 2, 'Habilidades Directivas', {
    dic: '01/12/26',
    feb: '20/01/27',
    jun: '07/06/27',
    sep: '09/09/27',
  }),
  makeSubj('ade-2-intacc', 2, 'International Accounting and Auditing', {
    dic: '09/12/26',
    feb: '18/01/27',
    jun: '03/06/27',
    sep: '06/09/27',
  }),
  makeSubj('ade-2-intmgr', 2, 'International Managerial Skills', {
    dic: '02/12/26',
    feb: '20/01/27',
    jun: '07/06/27',
    sep: '01/09/27',
  }),
];

const ADE_3: CatalogSubject[] = [
  makeSubj('ade-3-est1', 3, 'Dirección Estratégica I', {
    dic: '09/12/26',
    feb: '18/01/27',
    jun: '08/06/27',
    sep: '14/09/27',
  }),
  makeSubj('ade-3-cges1', 3, 'Contabilidad de Gestión I', {
    dic: '30/11/26',
    feb: '21/01/27',
    jun: '24/05/27',
    sep: '07/09/27',
  }),
  makeSubj('ade-3-fin1', 3, 'Dirección Financiera I', {
    dic: '09/12/26',
    feb: '27/01/27',
    jun: '28/05/27',
    sep: '03/09/27',
  }),
  makeSubj('ade-3-entm', 3, 'Entorno Económico Mundial y Nacional', {
    dic: '30/11/26',
    feb: '03/02/27',
    jun: '01/06/27',
    sep: '01/09/27',
  }),
  makeSubj('ade-3-rrhh1', 3, 'Dirección de Recursos Humanos I', {
    dic: '02/12/26',
    feb: '19/01/27',
    jun: '25/05/27',
    sep: '13/09/27',
  }),
  makeSubj('ade-3-cges2', 3, 'Contabilidad de Gestión II', {
    dic: '10/12/26',
    feb: '26/01/27',
    jun: '27/05/27',
    sep: '09/09/27',
  }),
  makeSubj('ade-3-est2', 3, 'Dirección Estratégica II', {
    dic: '03/12/26',
    feb: '29/01/27',
    jun: '26/05/27',
    sep: '02/09/27',
  }),
  makeSubj('ade-3-ope1', 3, 'Dirección de Operaciones I', {
    dic: '10/12/26',
    feb: '01/02/27',
    jun: '02/06/27',
    sep: '06/09/27',
  }),
  makeSubj('ade-3-fin2', 3, 'Dirección Financiera II', {
    dic: '01/12/26',
    feb: '25/01/27',
    jun: '07/06/27',
    sep: '08/09/27',
  }),
  makeSubj('ade-3-ecmet', 3, 'Econometría', {
    dic: '11/12/26',
    feb: '22/01/27',
    jun: '31/05/27',
    sep: '10/09/27',
  }),
  makeSubj('ade-3-appecm', 3, 'Applied Econometrics for International Business', {
    dic: '11/12/26',
    feb: '22/01/27',
    jun: '31/05/27',
    sep: '10/09/27',
  }),
  makeSubj('ade-3-fr', 3, 'Francés Aplicado a la Gestión de Empresas', {
    dic: '03/12/26',
    feb: '02/02/27',
    jun: '04/06/27',
    sep: '13/09/27',
  }),
  makeSubj('ade-3-ing', 3, 'Inglés Aplicado a la Gestión de Empresas', {
    dic: '03/12/26',
    feb: '02/02/27',
    jun: '04/06/27',
    sep: '13/09/27',
  }),
  makeSubj('ade-3-engint', 3, 'English for International Business', {
    dic: '03/12/26',
    feb: '02/02/27',
    jun: '04/06/27',
    sep: '13/09/27',
  }),
];

const ADE_4: CatalogSubject[] = [
  makeSubj('ade-4-si', 4, 'Dirección de Sistemas de Información', {
    dic: '09/12/26',
    feb: '26/01/27',
    jun: '01/06/27',
    sep: '14/09/27',
  }),
  makeSubj('ade-4-rrhh2', 4, 'Dirección de Recursos Humanos II', {
    dic: '03/12/26',
    feb: '25/01/27',
    jun: '27/05/27',
    sep: '02/09/27',
  }),
  makeSubj('ade-4-ope2', 4, 'Dirección de Operaciones II', {
    dic: '30/11/26',
    feb: '20/01/27',
    jun: '25/05/27',
    sep: '03/09/27',
  }),
  makeSubj('ade-4-inv', 4, 'Investigación de Mercados', {
    dic: '02/12/26',
    feb: '21/01/27',
    jun: '07/06/27',
    sep: '01/09/27',
  }),
  makeSubj('ade-4-proy', 4, 'Gestión de Proyectos', {
    dic: '10/12/26',
    feb: '03/02/27',
    jun: '02/06/27',
    sep: '09/09/27',
  }),
  makeSubj('ade-4-pol', 4, 'Teoría y Política Económica', {
    dic: '10/12/26',
    feb: '02/02/27',
    jun: '04/06/27',
    sep: '07/09/27',
  }),
  makeSubj('ade-4-crea', 4, 'Creación de Empresas', {
    dic: '03/12/26',
    feb: '19/01/27',
    jun: '03/06/27',
    sep: '08/09/27',
  }),
  makeSubj('ade-4-soc', 4, 'Sociología', {
    dic: '02/12/26',
    feb: '27/01/27',
    jun: '24/05/27',
    sep: '10/09/27',
  }),
  makeSubj('ade-4-rsc', 4, 'Responsabilidad Social de las Empresas', {
    dic: '10/12/26',
    feb: '01/02/27',
    jun: '08/06/27',
    sep: '06/09/27',
  }),
  makeSubj('ade-4-fam', 4, 'International Management of Family Business', {
    dic: '01/12/26',
    feb: '27/01/27',
    jun: '09/06/27',
    sep: '13/09/27',
  }),
];

// =========================================================================
// C) GRADO EN DERECHO (Campus de Algeciras)
// =========================================================================
const DERECHO_1: CatalogSubject[] = [
  makeSubj('der-1-const1', 1, 'Derecho Constitucional I', {
    dic: '11/12/26',
    feb: '03/02/27',
    jun: '08/06/27',
    sep: '13/09/27',
  }),
  makeSubj('der-1-rom', 1, 'Derecho Romano', {
    dic: '02/12/26',
    feb: '19/01/27',
    jun: '25/05/27',
    sep: '02/09/27',
  }),
  makeSubj('der-1-hist', 1, 'Historia del Derecho', {
    dic: '09/12/26',
    feb: '21/01/27',
    jun: '28/05/27',
    sep: '09/09/27',
  }),
  makeSubj('der-1-inst', 1, 'Instituciones Básicas del Derecho', {
    dic: '30/11/26',
    feb: '29/01/27',
    jun: '02/06/27',
    sep: '07/09/27',
  }),
  makeSubj('der-1-teo', 1, 'Teoría del Derecho', {
    dic: '10/12/26',
    feb: '01/02/27',
    jun: '09/06/27',
    sep: '10/09/27',
  }),
  makeSubj('der-1-civ1', 1, 'Derecho Civil I', {
    dic: '03/12/26',
    feb: '20/01/27',
    jun: '24/05/27',
    sep: '03/09/27',
  }),
  makeSubj('der-1-const2', 1, 'Derecho Constitucional II', {
    dic: '30/11/26',
    feb: '02/02/27',
    jun: '07/06/27',
    sep: '10/09/27',
  }),
  makeSubj('der-1-eco', 1, 'Economía', {
    dic: '03/12/26',
    feb: '18/01/27',
    jun: '25/05/27',
    sep: '07/09/27',
  }),
  makeSubj('der-1-pen', 1, 'Introducción al Derecho Penal', {
    dic: '04/12/26',
    feb: '26/01/27',
    jun: '02/06/27',
    sep: '08/09/27',
  }),
  makeSubj('der-1-hab', 1, 'Habilidades Básicas del Jurista', {
    jun: '31/05/27',
    sep: '14/09/27',
  }),
  makeSubj('der-1-proc1', 1, 'Derecho Procesal I (repetidores)', {
    dic: '01/12/26',
    feb: '18/01/27',
    jun: '04/06/27',
    sep: '01/09/27',
  }),
];

const DERECHO_2: CatalogSubject[] = [
  makeSubj('der-2-adm1', 2, 'Derecho Administrativo I', {
    dic: '10/12/26',
    feb: '19/01/27',
    jun: '10/06/27',
    sep: '03/09/27',
  }),
  makeSubj('der-2-civ2', 2, 'Derecho Civil II', {
    dic: '04/12/26',
    feb: '26/01/27',
    jun: '31/05/27',
    sep: '14/09/27',
  }),
  makeSubj('der-2-const3', 2, 'Derecho Constitucional III', {
    dic: '02/12/26',
    feb: '01/02/27',
    jun: '25/05/27',
    sep: '09/09/27',
  }),
  makeSubj('der-2-intp1', 2, 'Derecho Internacional Público I', {
    dic: '03/12/26',
    feb: '22/01/27',
    jun: '28/05/27',
    sep: '02/09/27',
  }),
  makeSubj('der-2-pen1', 2, 'Derecho Penal I', {
    dic: '01/12/26',
    feb: '03/02/27',
    jun: '03/06/27',
    sep: '06/09/27',
  }),
  makeSubj('der-2-adm2', 2, 'Derecho Administrativo II', {
    dic: '04/12/26',
    feb: '19/01/27',
    jun: '01/06/27',
    sep: '03/09/27',
  }),
  makeSubj('der-2-fin1', 2, 'Derecho Financiero y Tributario I', {
    dic: '09/12/26',
    feb: '20/01/27',
    jun: '09/06/27',
    sep: '10/09/27',
  }),
  makeSubj('der-2-intp2', 2, 'Derecho Internacional Público II', {
    dic: '11/12/26',
    feb: '02/02/27',
    jun: '07/06/27',
    sep: '07/09/27',
  }),
  makeSubj('der-2-merc1', 2, 'Derecho Mercantil I', {
    dic: '30/11/26',
    feb: '21/01/27',
    jun: '24/05/27',
    sep: '13/09/27',
  }),
  makeSubj('der-2-pen2', 2, 'Derecho Penal II', {
    dic: '02/12/26',
    feb: '18/01/27',
    jun: '27/05/27',
    sep: '01/09/27',
  }),
  makeSubj('der-2-ue', 2, 'Inst. y Derecho de la Unión Europea', {
    dic: '03/12/26',
    feb: '25/01/27',
    jun: '04/06/27',
    sep: '08/09/27',
  }),
];

const DERECHO_3: CatalogSubject[] = [
  makeSubj('der-3-adm3', 3, 'Derecho Administrativo III', {
    dic: '02/12/26',
    feb: '19/01/27',
    jun: '31/05/27',
    sep: '02/09/27',
  }),
  makeSubj('der-3-civ3', 3, 'Derecho Civil III', {
    dic: '02/12/26',
    feb: '27/01/27',
    jun: '01/06/27',
    sep: '08/09/27',
  }),
  makeSubj('der-3-trab1', 3, 'Derecho del Trabajo I', {
    dic: '01/12/26',
    feb: '26/01/27',
    jun: '28/05/27',
    sep: '08/09/27',
  }),
  makeSubj('der-3-fin2', 3, 'Derecho Financiero y Tributario II', {
    dic: '11/12/26',
    feb: '02/02/27',
    jun: '09/06/27',
    sep: '07/09/27',
  }),
  makeSubj('der-3-merc2', 3, 'Derecho Mercantil II', {
    dic: '30/11/26',
    feb: '21/01/27',
    jun: '07/06/27',
    sep: '14/09/27',
  }),
  makeSubj('der-3-proc2', 3, 'Derecho Procesal II', {
    dic: '03/12/26',
    feb: '29/01/27',
    jun: '25/05/27',
    sep: '09/09/27',
  }),
  makeSubj('der-3-arg', 3, 'Argumentación Jurídica', {
    dic: '03/12/26',
    feb: '22/01/27',
    jun: '24/05/27',
    sep: '03/09/27',
  }),
  makeSubj('der-3-civ4', 3, 'Derecho Civil IV', {
    dic: '01/12/26',
    feb: '18/01/27',
    jun: '31/05/27',
    sep: '01/09/27',
  }),
  makeSubj('der-3-trab2', 3, 'Derecho del Trabajo II', {
    dic: '09/12/26',
    feb: '20/01/27',
    jun: '02/06/27',
    sep: '08/09/27',
  }),
  makeSubj('der-3-ecl', 3, 'Derecho Eclesiástico', {
    dic: '10/12/26',
    feb: '01/02/27',
    jun: '08/06/27',
    sep: '13/09/27',
  }),
  makeSubj('der-3-fin3', 3, 'Derecho Financiero y Tributario III', {
    dic: '09/12/26',
    feb: '29/01/27',
    jun: '04/06/27',
    sep: '10/09/27',
  }),
  makeSubj('der-3-ipr1', 3, 'Derecho Internacional Privado I', {
    dic: '04/12/26',
    feb: '25/01/27',
    jun: '27/05/27',
    sep: '06/09/27',
  }),
];

const DERECHO_4: CatalogSubject[] = [
  makeSubj('der-4-adm4', 4, 'Derecho Administrativo IV', {
    dic: '03/12/26',
    feb: '01/02/27',
    jun: '09/06/27',
    sep: '08/09/27',
  }),
  makeSubj('der-4-aut', 4, 'Derecho Autonómico', {
    dic: '04/12/26',
    feb: '29/01/27',
    jun: '08/06/27',
    sep: '06/09/27',
  }),
  makeSubj('der-4-danos', 4, 'Derecho de Daños', {
    dic: '03/12/26',
    feb: '01/02/27',
    jun: '09/06/27',
    sep: '06/09/27',
  }),
  makeSubj('der-4-contciv', 4, 'Derecho de la Contratación Civil', {
    dic: '01/12/26',
    feb: '18/01/27',
    jun: '07/06/27',
    sep: '10/09/27',
  }),
  makeSubj('der-4-ss', 4, 'Derecho de la Seguridad Social', {
    dic: '30/11/26',
    feb: '02/02/27',
    jun: '24/05/27',
    sep: '01/09/27',
  }),
  makeSubj('der-4-matr', 4, 'Derecho Matrimonial Comparado', {
    dic: '19/11/26',
    feb: '22/01/27',
    jun: '27/05/27',
    sep: '02/09/27',
  }),
  makeSubj('der-4-mercunif', 4, 'Derecho Mercantil Uniforme', {
    dic: '09/12/26',
    feb: '25/01/27',
    jun: '02/06/27',
    sep: '03/09/27',
  }),
  makeSubj('der-4-penemp', 4, 'Derecho Penal de la Empresa', {
    dic: '10/12/26',
    feb: '20/01/27',
    jun: '26/05/27',
    sep: '01/09/27',
  }),
  makeSubj('der-4-penit', 4, 'Derecho Penitenciario', {
    dic: '11/12/26',
    feb: '25/01/27',
    jun: '02/06/27',
    sep: '02/09/27',
  }),
  makeSubj('der-4-tribue', 4, 'Derecho Tributario UE', {
    dic: '10/12/26',
    feb: '18/01/27',
    jun: '28/05/27',
    sep: '03/09/27',
  }),
  makeSubj('der-4-tribemp', 4, 'Derecho Tributario Empresarial', {
    dic: '09/12/26',
    feb: '22/01/27',
    jun: '03/06/27',
    sep: '14/09/27',
  }),
  makeSubj('der-4-histpol', 4, 'Historia de las Ideas Políticas', {
    dic: '02/12/26',
    feb: '20/01/27',
    jun: '26/05/27',
    sep: '10/09/27',
  }),
  makeSubj('der-4-prl', 4, 'Prevención de Riesgos y Tutela Dº Laborales', {
    dic: '01/12/26',
    feb: '29/01/27',
    jun: '08/06/27',
    sep: '14/09/27',
  }),
  makeSubj('der-4-relint', 4, 'Relaciones Internacionales', {
    dic: '01/12/26',
    feb: '22/01/27',
    jun: '03/06/27',
    sep: '13/09/27',
  }),
  makeSubj('der-4-ipr2', 4, 'Derecho Internacional Privado II', {
    dic: '30/11/26',
    feb: '27/01/27',
    jun: '01/06/27',
    sep: '09/09/27',
  }),
  makeSubj('der-4-merc3', 4, 'Derecho Mercantil III', {
    dic: '04/12/26',
    feb: '03/02/27',
    jun: '25/05/27',
    sep: '08/09/27',
  }),
  makeSubj('der-4-proc3', 4, 'Derecho Procesal III', {
    dic: '01/12/26',
    feb: '26/01/27',
    jun: '27/05/27',
    sep: '07/09/27',
  }),
  makeSubj('der-4-ing', 4, 'Terminología Jurídica Básica en Lengua Inglesa', {
    dic: '09/12/26',
    feb: '21/01/27',
    jun: '04/06/27',
    sep: '13/09/27',
  }),
  makeSubj('der-4-tfg', 4, 'Trabajo Fin de Grado', {
    dic: '15-17/12/26',
    feb: '08-09/02/27',
    jun: '14-18/06/27',
    sep: '16-20/09/27',
  }),
];

// =========================================================================
// D) DOBLE GRADO EN DERECHO Y RRLL Y RRHH (Campus de Algeciras)
// =========================================================================
const DG_1: CatalogSubject[] = [
  makeSubj('dg-1-rom', 1, 'Derecho Romano', {
    dic: '02/12/26',
    feb: '19/01/27',
    jun: '25/05/27',
    sep: '02/09/27',
  }),
  makeSubj('dg-1-teo', 1, 'Teoría del Derecho', {
    dic: '10/12/26',
    feb: '01/02/27',
    jun: '09/06/27',
    sep: '10/09/27',
  }),
  makeSubj('dg-1-inst', 1, 'Instituciones Básicas del Derecho', {
    dic: '30/11/26',
    feb: '29/01/27',
    jun: '02/06/27',
    sep: '07/09/27',
  }),
  makeSubj('dg-1-const1', 1, 'Derecho Constitucional I', {
    dic: '11/12/26',
    feb: '03/02/27',
    jun: '08/06/27',
    sep: '13/09/27',
  }),
  makeSubj('dg-1-est', 1, 'Estadística', {
    dic: '01/12/26',
    feb: '18/01/27',
    jun: '27/05/27',
    sep: '06/09/27',
  }),
  makeSubj('dg-1-civ1', 1, 'Derecho Civil I', {
    dic: '03/12/26',
    feb: '20/01/27',
    jun: '24/05/27',
    sep: '03/09/27',
  }),
  makeSubj('dg-1-pen', 1, 'Introducción al Derecho Penal', {
    dic: '04/12/26',
    feb: '26/01/27',
    jun: '02/06/27',
    sep: '08/09/27',
  }),
  makeSubj('dg-1-const2', 1, 'Derecho Constitucional II', {
    dic: '30/11/26',
    feb: '02/02/27',
    jun: '07/06/27',
    sep: '10/09/27',
  }),
  makeSubj('dg-1-hab', 1, 'Habilidades Básicas del Jurista', {
    jun: '31/05/27',
    sep: '14/09/27',
  }),
  makeSubj('dg-1-teorrll', 1, 'Teoría de las Relaciones Laborales', {
    dic: '09/12/26',
    feb: '01/02/27',
    jun: '28/05/27',
    sep: '02/09/27',
  }),
  makeSubj('dg-1-soctrab', 1, 'Sociología del Trabajo y del Empleo', {
    dic: '09/12/26',
    feb: '22/01/27',
    jun: '08/06/27',
    sep: '14/09/27',
  }),
  makeSubj('dg-1-admemp', 1, 'Administración de Empresas', {
    dic: '02/12/26',
    feb: '04/02/27',
    jun: '03/06/27',
    sep: '13/09/27',
  }),
  makeSubj('dg-1-proc1', 1, 'Derecho Procesal I (repetidores)', {
    dic: '01/12/26',
    feb: '18/01/27',
    jun: '04/06/27',
    sep: '01/09/27',
  }),
];

const DG_2: CatalogSubject[] = [
  makeSubj('dg-2-intp1', 2, 'Derecho Internacional Público I', {
    dic: '03/12/26',
    feb: '22/01/27',
    jun: '28/05/27',
    sep: '02/09/27',
  }),
  makeSubj('dg-2-civ2', 2, 'Derecho Civil II', {
    dic: '04/12/26',
    feb: '26/01/27',
    jun: '31/05/27',
    sep: '14/09/27',
  }),
  makeSubj('dg-2-const3', 2, 'Derecho Constitucional III', {
    dic: '02/12/26',
    feb: '01/02/27',
    jun: '25/05/27',
    sep: '09/09/27',
  }),
  makeSubj('dg-2-pen1', 2, 'Derecho Penal I', {
    dic: '01/12/26',
    feb: '03/02/27',
    jun: '03/06/27',
    sep: '06/09/27',
  }),
  makeSubj('dg-2-histsoc', 2, 'Historia Social y Económica', {
    dic: '30/11/26',
    feb: '29/01/27',
    jun: '08/06/27',
    sep: '08/09/27',
  }),
  makeSubj('dg-2-trab1', 2, 'Derecho del Trabajo I (RRLL)', {
    dic: '03/12/26',
    feb: '18/01/27',
    jun: '07/06/27',
    sep: '07/09/27',
  }),
  makeSubj('dg-2-intp2', 2, 'Derecho Internacional Público II', {
    dic: '11/12/26',
    feb: '02/02/27',
    jun: '07/06/27',
    sep: '07/09/27',
  }),
  makeSubj('dg-2-ue', 2, 'Inst. y Derecho de la Unión Europea', {
    dic: '03/12/26',
    feb: '25/01/27',
    jun: '04/06/27',
    sep: '08/09/27',
  }),
  makeSubj('dg-2-pen2', 2, 'Derecho Penal II', {
    dic: '02/12/26',
    feb: '18/01/27',
    jun: '27/05/27',
    sep: '01/09/27',
  }),
  makeSubj('dg-2-tec', 2, 'Técnicas de Investigación Social', {
    dic: '10/12/26',
    feb: '20/01/27',
    jun: '31/05/27',
    sep: '10/09/27',
  }),
  makeSubj('dg-2-trab2', 2, 'Derecho del Trabajo II (RRLL)', {
    dic: '01/12/26',
    feb: '19/01/27',
    jun: '24/05/27',
    sep: '13/09/27',
  }),
  makeSubj('dg-2-col', 2, 'Derecho Colectivo del Trabajo', {
    dic: '30/11/26',
    feb: '26/01/27',
    jun: '31/05/27',
    sep: '03/09/27',
  }),
  makeSubj('dg-2-ecotrab', 2, 'Economía del Trabajo', {
    dic: '01/12/26',
    feb: '03/02/27',
    jun: '01/06/27',
    sep: '01/09/27',
  }),
];

const DG_3: CatalogSubject[] = [
  makeSubj('dg-3-adm1', 3, 'Derecho Administrativo I', {
    dic: '10/12/26',
    feb: '19/01/27',
    jun: '10/06/27',
    sep: '03/09/27',
  }),
  makeSubj('dg-3-proc2', 3, 'Derecho Procesal II', {
    dic: '03/12/26',
    feb: '29/01/27',
    jun: '25/05/27',
    sep: '09/09/27',
  }),
  makeSubj('dg-3-orgtrab', 3, 'Organización del Trabajo', {
    dic: '02/12/26',
    feb: '25/01/27',
    jun: '28/05/27',
    sep: '08/09/27',
  }),
  makeSubj('dg-3-conf', 3, 'Gestión del Conflicto', {
    dic: '04/12/26',
    feb: '27/01/27',
    jun: '09/06/27',
    sep: '02/09/27',
  }),
  makeSubj('dg-3-ss1', 3, 'Derecho de la Seguridad Social I', {
    dic: '04/12/26',
    feb: '18/01/27',
    jun: '24/05/27',
    sep: '06/09/27',
  }),
  makeSubj('dg-3-adm2', 3, 'Derecho Administrativo II', {
    dic: '04/12/26',
    feb: '19/01/27',
    jun: '01/06/27',
    sep: '03/09/27',
  }),
  makeSubj('dg-3-fin1', 3, 'Derecho Financiero y Tributario I', {
    dic: '09/12/26',
    feb: '20/01/27',
    jun: '09/06/27',
    sep: '10/09/27',
  }),
  makeSubj('dg-3-merc1', 3, 'Derecho Mercantil I', {
    dic: '30/11/26',
    feb: '21/01/27',
    jun: '24/05/27',
    sep: '13/09/27',
  }),
  makeSubj('dg-3-dgrrhh', 3, 'Dirección y Gestión de Recursos Humanos', {
    dic: '11/12/26',
    feb: '29/01/27',
    jun: '27/05/27',
    sep: '01/09/27',
  }),
  makeSubj('dg-3-sistrrll', 3, 'Sistemas de Relaciones Laborales', {
    dic: '10/12/26',
    feb: '02/02/27',
    jun: '03/06/27',
    sep: '06/09/27',
  }),
  makeSubj('dg-3-ss2', 3, 'Derecho de la Seguridad Social II', {
    dic: '11/12/26',
    feb: '27/01/27',
    jun: '28/05/27',
    sep: '07/09/27',
  }),
  makeSubj('dg-3-empleo', 3, 'Derecho del Empleo', {
    dic: '01/12/26',
    feb: '26/01/27',
    jun: '04/06/27',
    sep: '14/09/27',
  }),
];

const DG_4: CatalogSubject[] = [
  makeSubj('dg-4-adm3', 4, 'Derecho Administrativo III', {
    dic: '02/12/26',
    feb: '19/01/27',
    jun: '31/05/27',
    sep: '02/09/27',
  }),
  makeSubj('dg-4-civ3', 4, 'Derecho Civil III', {
    dic: '02/12/26',
    feb: '27/01/27',
    jun: '01/06/27',
    sep: '08/09/27',
  }),
  makeSubj('dg-4-fin2', 4, 'Derecho Financiero y Tributario II', {
    dic: '11/12/26',
    feb: '02/02/27',
    jun: '09/06/27',
    sep: '07/09/27',
  }),
  makeSubj('dg-4-merc2', 4, 'Derecho Mercantil II', {
    dic: '30/11/26',
    feb: '21/01/27',
    jun: '07/06/27',
    sep: '14/09/27',
  }),
  makeSubj('dg-4-rjprl', 4, 'RJ de la Prevención de Riesgos Laborales', {
    dic: '09/12/26',
    feb: '29/01/27',
    jun: '27/05/27',
    sep: '10/09/27',
  }),
  makeSubj('dg-4-polsoc', 4, 'Políticas Sociolaborales', {
    dic: '10/12/26',
    feb: '25/01/27',
    jun: '02/06/27',
    sep: '09/09/27',
  }),
  makeSubj('dg-4-ecl', 4, 'Derecho Eclesiástico', {
    dic: '10/12/26',
    feb: '01/02/27',
    jun: '08/06/27',
    sep: '13/09/27',
  }),
  makeSubj('dg-4-civ4', 4, 'Derecho Civil IV', {
    dic: '01/12/26',
    feb: '18/01/27',
    jun: '31/05/27',
    sep: '01/09/27',
  }),
  makeSubj('dg-4-fin3', 4, 'Derecho Financiero y Tributario III', {
    dic: '09/12/26',
    feb: '29/01/27',
    jun: '04/06/27',
    sep: '10/09/27',
  }),
  makeSubj('dg-4-ipr1', 4, 'Derecho Internacional Privado I', {
    dic: '04/12/26',
    feb: '25/01/27',
    jun: '27/05/27',
    sep: '06/09/27',
  }),
  makeSubj('dg-4-arg', 4, 'Argumentación Jurídica', {
    dic: '03/12/26',
    feb: '22/01/27',
    jun: '24/05/27',
    sep: '03/09/27',
  }),
  makeSubj('dg-4-gesemp', 4, 'Análisis de la Gestión Empresarial', {
    dic: '02/12/26',
    feb: '19/01/27',
    jun: '07/06/27',
    sep: '08/09/27',
  }),
  makeSubj('dg-4-saludprl', 4, 'Salud Laboral y Técnicas de PRL', {
    dic: '11/12/26',
    feb: '02/02/27',
    jun: '01/06/27',
    sep: '13/09/27',
  }),
  makeSubj('dg-4-dirrrhh', 4, 'Dirección Estratégica de Recursos Humanos', {
    dic: '09/12/26',
    feb: '20/01/27',
    jun: '26/05/27',
    sep: '02/09/27',
  }),
];

const DG_5: CatalogSubject[] = [
  makeSubj('dg-5-direst', 5, 'Dirección Estratégica de la Empresa', {
    dic: '03/12/26',
    feb: '21/01/27',
    jun: '08/06/27',
    sep: '03/09/27',
  }),
  makeSubj('dg-5-aud', 5, 'Auditoría de Recursos Humanos', {
    dic: '01/12/26',
    feb: '22/01/27',
    jun: '26/05/27',
    sep: '09/09/27',
  }),
  makeSubj('dg-5-tut1', 5, 'Tutela de los Derechos Laborales I', {
    dic: '04/12/26',
    feb: '18/01/27',
    jun: '03/06/27',
    sep: '07/09/27',
  }),
  makeSubj('dg-5-ing', 5, 'Inglés para las Relaciones Laborales', {
    dic: '30/11/26',
    feb: '02/02/27',
    jun: '02/06/27',
    sep: '14/09/27',
  }),
  makeSubj('dg-5-proc3', 5, 'Derecho Procesal III', {
    dic: '01/12/26',
    feb: '26/01/27',
    jun: '27/05/27',
    sep: '07/09/27',
  }),
  makeSubj('dg-5-merc3', 5, 'Derecho Mercantil III', {
    dic: '04/12/26',
    feb: '03/02/27',
    jun: '25/05/27',
    sep: '08/09/27',
  }),
  makeSubj('dg-5-ipr2', 5, 'Derecho Internacional Privado II', {
    dic: '30/11/26',
    feb: '27/01/27',
    jun: '01/06/27',
    sep: '09/09/27',
  }),
  makeSubj('dg-5-tut2', 5, 'Tutela de los Derechos Laborales II', {
    dic: '09/12/26',
    feb: '01/02/27',
    jun: '31/05/27',
    sep: '03/09/27',
  }),
  makeSubj('dg-5-tfg', 5, 'Trabajo Fin de Grado Derecho / RRLL', {
    dic: '16-17/12/26',
    feb: '08-09/02/27',
    jun: '14-18/06/27',
    sep: '16-20/09/27',
  }),
];

// =========================================================================
// E) GRADO EN ENFERMERÍA (Campus de Algeciras) - Catálogo estructurado 1º–4º
// =========================================================================
const ENF_1: CatalogSubject[] = [
  makeNursingSubj('enf-1-anat', 1, 'Anatomía Humana'),
  makeNursingSubj('enf-1-bioq', 1, 'Bioquímica y Biología Molecular'),
  makeNursingSubj('enf-1-fisio', 1, 'Fisiología Humana'),
  makeNursingSubj('enf-1-psico', 1, 'Psicología y Comunicación en Ciencias de la Salud'),
  makeNursingSubj('enf-1-fund', 1, 'Fundamentos de Enfermería'),
  makeNursingSubj('enf-1-estad', 1, 'Bioestadística e Informática Aplicada'),
  makeNursingSubj('enf-1-etica', 1, 'Historia, Teoría y Ética de la Enfermería'),
  makeNursingSubj('enf-1-saludpub', 1, 'Salud Pública y Epidemiología'),
];

const ENF_2: CatalogSubject[] = [
  makeNursingSubj('enf-2-farma', 2, 'Farmacología Clínica'),
  makeNursingSubj('enf-2-nutri', 2, 'Nutrición y Dietética'),
  makeNursingSubj('enf-2-fisiopat', 2, 'Fisiopatología'),
  makeNursingSubj('enf-2-clin1', 2, 'Enfermería Clínica I'),
  makeNursingSubj('enf-2-clin2', 2, 'Enfermería Clínica II'),
  makeNursingSubj('enf-2-com1', 2, 'Enfermería Comunitaria I'),
  makeNursingSubj('enf-2-micr', 2, 'Microbiología y Parasitología'),
  makeNursingSubj('enf-2-prac1', 2, 'Prácticum Clínico I'),
];

const ENF_3: CatalogSubject[] = [
  makeNursingSubj('enf-3-matinf', 3, 'Enfermería Materno-Infantil y Adolescencia'),
  makeNursingSubj('enf-3-saludmen', 3, 'Enfermería en Salud Mental'),
  makeNursingSubj('enf-3-geria', 3, 'Enfermería Gerontológica y Cuidados Paliativos'),
  makeNursingSubj('enf-3-com2', 3, 'Enfermería Comunitaria II'),
  makeNursingSubj('enf-3-clin3', 3, 'Enfermería Clínica III'),
  makeNursingSubj('enf-3-inv', 3, 'Metodología de la Investigación en Enfermería'),
  makeNursingSubj('enf-3-prac2', 3, 'Prácticum Clínico II'),
];

const ENF_4: CatalogSubject[] = [
  makeNursingSubj('enf-4-urg', 4, 'Cuidados Críticos, Urgencias y Emergencias'),
  makeNursingSubj('enf-4-gest', 4, 'Gestión y Administración de los Servicios de Enfermería'),
  makeNursingSubj('enf-4-prac3', 4, 'Prácticum Clínico III'),
  makeNursingSubj('enf-4-prac4', 4, 'Prácticum Clínico IV'),
  makeNursingSubj('enf-4-tfg', 4, 'Trabajo Fin de Grado (Enfermería)'),
];

// =========================================================================
// CATALOG LOOKUP & INDEX
// =========================================================================
const ALL_CATALOGS: DegreeExamCatalog[] = [
  {
    key: 'gim',
    degreeLabel: 'Ingeniería Mecánica',
    isNursing: false,
    courses: [
      { year: 1, label: '1º Curso', subjects: ETSIA_COMMON_1 },
      { year: 2, label: '2º Curso', subjects: ETSIA_COMMON_2 },
      { year: 3, label: '3º Curso', subjects: GIM_3 },
      { year: 4, label: '4º Curso', subjects: GIM_4 },
    ],
  },
  {
    key: 'gie',
    degreeLabel: 'Ingeniería Eléctrica',
    isNursing: false,
    courses: [
      { year: 1, label: '1º Curso', subjects: ETSIA_COMMON_1 },
      { year: 2, label: '2º Curso', subjects: ETSIA_COMMON_2 },
      { year: 3, label: '3º Curso', subjects: GIE_3 },
      { year: 4, label: '4º Curso', subjects: GIE_4 },
    ],
  },
  {
    key: 'giei',
    degreeLabel: 'Ingeniería Electrónica Industrial',
    isNursing: false,
    courses: [
      { year: 1, label: '1º Curso', subjects: ETSIA_COMMON_1 },
      { year: 2, label: '2º Curso', subjects: ETSIA_COMMON_2 },
      { year: 3, label: '3º Curso', subjects: GIEI_3 },
      { year: 4, label: '4º Curso', subjects: GIEI_4 },
    ],
  },
  {
    key: 'giti',
    degreeLabel: 'Ingeniería en Tecnologías Industriales',
    isNursing: false,
    courses: [
      { year: 1, label: '1º Curso', subjects: ETSIA_COMMON_1 },
      { year: 2, label: '2º Curso', subjects: ETSIA_COMMON_2 },
      { year: 3, label: '3º Curso', subjects: buildGiti3() },
      { year: 4, label: '4º Curso', subjects: buildGiti4() },
    ],
  },
  {
    key: 'etsia_comun',
    degreeLabel: 'Ingenierías ETSIA (Tronco Común 1º y 2º)',
    isNursing: false,
    note: 'Mostrando las asignaturas comunes de 1º y 2º de la ETSIA con sus fechas oficiales 2026/27.',
    courses: [
      { year: 1, label: '1º Curso', subjects: ETSIA_COMMON_1 },
      { year: 2, label: '2º Curso', subjects: ETSIA_COMMON_2 },
    ],
  },
  {
    key: 'ade',
    degreeLabel: 'Administración y Dirección de Empresas (ADE)',
    isNursing: false,
    courses: [
      { year: 1, label: '1º Curso', subjects: ADE_1 },
      { year: 2, label: '2º Curso', subjects: ADE_2 },
      { year: 3, label: '3º Curso', subjects: ADE_3 },
      { year: 4, label: '4º Curso', subjects: ADE_4 },
    ],
  },
  {
    key: 'derecho',
    degreeLabel: 'Grado en Derecho',
    isNursing: false,
    courses: [
      { year: 1, label: '1º Curso', subjects: DERECHO_1 },
      { year: 2, label: '2º Curso', subjects: DERECHO_2 },
      { year: 3, label: '3º Curso', subjects: DERECHO_3 },
      { year: 4, label: '4º Curso', subjects: DERECHO_4 },
    ],
  },
  {
    key: 'doble_derecho_rrll',
    degreeLabel: 'Doble Grado Derecho-RRLL',
    isNursing: false,
    courses: [
      { year: 1, label: '1º Curso', subjects: DG_1 },
      { year: 2, label: '2º Curso', subjects: DG_2 },
      { year: 3, label: '3º Curso', subjects: DG_3 },
      { year: 4, label: '4º Curso', subjects: DG_4 },
      { year: 5, label: '5º Curso', subjects: DG_5 },
    ],
  },
  {
    key: 'rrll',
    degreeLabel: 'Grado en Relaciones Laborales y RRHH',
    isNursing: false,
    note: 'Asignaturas laborales y troncales del Campus de Algeciras (plan Derecho-RRLL).',
    courses: [
      {
        year: 1,
        label: '1º Curso',
        subjects: DG_1.filter((s) =>
          ['dg-1-est', 'dg-1-teorrll', 'dg-1-soctrab', 'dg-1-admemp', 'dg-1-teo', 'dg-1-const1'].includes(
            s.id
          )
        ),
      },
      {
        year: 2,
        label: '2º Curso',
        subjects: DG_2.filter((s) =>
          ['dg-2-histsoc', 'dg-2-trab1', 'dg-2-tec', 'dg-2-trab2', 'dg-2-col', 'dg-2-ecotrab'].includes(
            s.id
          )
        ),
      },
      {
        year: 3,
        label: '3º Curso',
        subjects: DG_3.filter((s) =>
          ['dg-3-orgtrab', 'dg-3-conf', 'dg-3-ss1', 'dg-3-dgrrhh', 'dg-3-sistrrll', 'dg-3-ss2', 'dg-3-empleo'].includes(
            s.id
          )
        ),
      },
      {
        year: 4,
        label: '4º Curso',
        subjects: [
          ...DG_4.filter((s) =>
            ['dg-4-rjprl', 'dg-4-polsoc', 'dg-4-gesemp', 'dg-4-saludprl', 'dg-4-dirrrhh'].includes(
              s.id
            )
          ),
          ...DG_5.filter((s) =>
            ['dg-5-direst', 'dg-5-aud', 'dg-5-tut1', 'dg-5-ing', 'dg-5-tut2', 'dg-5-tfg'].includes(
              s.id
            )
          ).map((s) => ({ ...s, year: 4, courseLabel: '4º Curso' })),
        ],
      },
    ],
  },
  {
    key: 'enfermeria',
    degreeLabel: 'Grado en Enfermería',
    isNursing: true,
    note: 'Las fechas exactas de Enfermería se publican por curso dentro de cada período oficial de convocatoria. Puedes añadir o editar la fecha exacta de cada asignatura y aparecerá al instante en Mi calendario.',
    courses: [
      { year: 1, label: '1º Curso', subjects: ENF_1 },
      { year: 2, label: '2º Curso', subjects: ENF_2 },
      { year: 3, label: '3º Curso', subjects: ENF_3 },
      { year: 4, label: '4º Curso', subjects: ENF_4 },
    ],
  },
];

const SUBJECT_INDEX: Map<string, CatalogSubject> = (() => {
  const map = new Map<string, CatalogSubject>();
  for (const cat of ALL_CATALOGS) {
    for (const group of cat.courses) {
      for (const subj of group.subjects) {
        if (!map.has(subj.id)) {
          map.set(subj.id, subj);
        }
      }
    }
  }
  return map;
})();

function normalize(raw?: string | null): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getCatalogForDegree(degree?: string | null): DegreeExamCatalog | null {
  const norm = normalize(degree);
  if (!norm) return null;

  if (norm.includes('mecanica')) return ALL_CATALOGS.find((c) => c.key === 'gim')!;
  if (norm.includes('electrica')) return ALL_CATALOGS.find((c) => c.key === 'gie')!;
  if (norm.includes('electronica')) return ALL_CATALOGS.find((c) => c.key === 'giei')!;
  if (norm.includes('tecnologias industriales')) return ALL_CATALOGS.find((c) => c.key === 'giti')!;
  if (norm.includes('civil') || norm.includes('renovables') || norm.includes('ingenier')) {
    return ALL_CATALOGS.find((c) => c.key === 'etsia_comun')!;
  }
  if (norm.includes('ade') || norm.includes('administracion y direccion')) {
    return ALL_CATALOGS.find((c) => c.key === 'ade')!;
  }
  if (norm.includes('doble') || (norm.includes('derecho') && norm.includes('rrll'))) {
    return ALL_CATALOGS.find((c) => c.key === 'doble_derecho_rrll')!;
  }
  if (norm.includes('relaciones laborales') || norm.includes('rrll') || norm.includes('rrhh')) {
    return ALL_CATALOGS.find((c) => c.key === 'rrll')!;
  }
  if (norm.includes('derecho')) {
    return ALL_CATALOGS.find((c) => c.key === 'derecho')!;
  }
  if (norm.includes('enferm')) {
    return ALL_CATALOGS.find((c) => c.key === 'enfermeria')!;
  }
  return null;
}

export function getCatalogSubjectById(subjectId: string): CatalogSubject | null {
  return SUBJECT_INDEX.get(subjectId) || null;
}

export function resolveEnrolledSubjects(enrolledIds?: string[] | null): CatalogSubject[] {
  if (!Array.isArray(enrolledIds) || enrolledIds.length === 0) return [];
  const list: CatalogSubject[] = [];
  const seen = new Set<string>();
  for (const id of enrolledIds) {
    if (seen.has(id)) continue;
    const found = SUBJECT_INDEX.get(id);
    if (found) {
      seen.add(id);
      list.push(found);
    }
  }
  return list;
}

function formatCustomIsoToDDMMYY(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
}

function getEffectiveSchedulesForSubject(
  subj: CatalogSubject,
  customExamDates?: CustomExamDatesMap | null
): Array<OfficialExamSchedule & { isCustom?: boolean }> {
  const customForSubj = customExamDates?.[subj.id];
  const order: ConvocatoriaKey[] = ['dic', 'feb', 'jun', 'sep'];
  const result: Array<OfficialExamSchedule & { isCustom?: boolean }> = [];

  for (const conv of order) {
    const customEntry = customForSubj?.[conv];
    if (customEntry && customEntry.date && /^\d{4}-\d{2}-\d{2}$/.test(customEntry.date)) {
      result.push({
        convocatoria: conv,
        startDate: customEntry.date,
        endDate: customEntry.date,
        dateDisplay: formatCustomIsoToDDMMYY(customEntry.date),
        time: customEntry.time?.trim() || undefined,
        aula: customEntry.aula?.trim() || undefined,
        isCustom: true,
      });
      continue;
    }

    const official = subj.exams.find((e) => e.convocatoria === conv);
    if (official && official.startDate) {
      result.push(official);
    }
  }

  return result;
}

function expandIsoDateRange(startIso: string, endIso: string): string[] {
  const sParts = startIso.split('-').map(Number);
  const eParts = endIso.split('-').map(Number);
  if (sParts.length !== 3 || eParts.length !== 3) return [];
  const cur = new Date(sParts[0], sParts[1] - 1, sParts[2]);
  const end = new Date(eParts[0], eParts[1] - 1, eParts[2]);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime())) return [];
  const dates: string[] = [];
  let guard = 0;
  while (cur <= end && guard < 31) {
    dates.push(
      `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(
        cur.getDate()
      ).padStart(2, '0')}`
    );
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return dates;
}

export function getEnrolledExamsForMonth(
  year: number,
  monthIndex0: number,
  enrolledIds?: string[] | null,
  customExamDates?: CustomExamDatesMap | null
): Map<string, CalendarExamEntry[]> {
  const map = new Map<string, CalendarExamEntry[]>();
  const subjects = resolveEnrolledSubjects(enrolledIds);
  if (subjects.length === 0) return map;

  const monthPrefix = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-`;

  for (const subj of subjects) {
    const schedules = getEffectiveSchedulesForSubject(subj, customExamDates);
    for (const sched of schedules) {
      const days = expandIsoDateRange(sched.startDate, sched.endDate);
      for (const iso of days) {
        if (!iso.startsWith(monthPrefix)) continue;
        const list = map.get(iso) || [];
        list.push({
          subjectId: subj.id,
          subjectName: subj.name,
          courseLabel: subj.courseLabel,
          convocatoria: sched.convocatoria,
          convocatoriaLabel: CONVOCATORIA_LABELS[sched.convocatoria],
          startDate: sched.startDate,
          endDate: sched.endDate,
          dateDisplay: sched.dateDisplay,
          time: sched.time,
          aula: sched.aula,
          isCustom: sched.isCustom,
        });
        map.set(iso, list);
      }
    }
  }

  for (const [iso, list] of map.entries()) {
    list.sort(
      (a, b) =>
        (a.time || '99:99').localeCompare(b.time || '99:99') ||
        a.subjectName.localeCompare(b.subjectName)
    );
    map.set(iso, list);
  }

  return map;
}

export function getEnrolledExamsForDate(
  isoDate: string,
  enrolledIds?: string[] | null,
  customExamDates?: CustomExamDatesMap | null
): CalendarExamEntry[] {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return [];
  const [yStr, mStr] = isoDate.split('-');
  const monthMap = getEnrolledExamsForMonth(
    Number(yStr),
    Number(mStr) - 1,
    enrolledIds,
    customExamDates
  );
  return monthMap.get(isoDate) || [];
}

export function getUpcomingEnrolledExams(
  fromIsoDate: string,
  enrolledIds?: string[] | null,
  customExamDates?: CustomExamDatesMap | null,
  limit = 8
): CalendarExamEntry[] {
  const subjects = resolveEnrolledSubjects(enrolledIds);
  if (subjects.length === 0) return [];
  const upcoming: CalendarExamEntry[] = [];
  for (const subj of subjects) {
    const schedules = getEffectiveSchedulesForSubject(subj, customExamDates);
    for (const sched of schedules) {
      if (sched.endDate >= fromIsoDate) {
        upcoming.push({
          subjectId: subj.id,
          subjectName: subj.name,
          courseLabel: subj.courseLabel,
          convocatoria: sched.convocatoria,
          convocatoriaLabel: CONVOCATORIA_LABELS[sched.convocatoria],
          startDate: sched.startDate,
          endDate: sched.endDate,
          dateDisplay: sched.dateDisplay,
          time: sched.time,
          aula: sched.aula,
          isCustom: sched.isCustom,
        });
      }
    }
  }
  upcoming.sort(
    (a, b) =>
      a.startDate.localeCompare(b.startDate) ||
      (a.time || '99:99').localeCompare(b.time || '99:99') ||
      a.subjectName.localeCompare(b.subjectName)
  );
  return upcoming.slice(0, limit);
}

export function getSubjectDisplaySchedules(
  subjectId: string,
  customExamDates?: CustomExamDatesMap | null
): Array<OfficialExamSchedule & { isCustom?: boolean }> {
  const subj = SUBJECT_INDEX.get(subjectId);
  if (!subj) return [];
  return getEffectiveSchedulesForSubject(subj, customExamDates);
}
