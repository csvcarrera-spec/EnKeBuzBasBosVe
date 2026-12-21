const path = require('path');
const { writeZip, xmlEsc } = require('./ooxml_zip');

function pXml(text, opts = {}) {
  const { bold = false, italic = false, size = 21, color = '1F2937', spaceBefore = 0, spaceAfter = 100, align = 'left' } = opts;
  const rPr = [
    `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>`,
    bold ? '<w:b/>' : '',
    italic ? '<w:i/>' : '',
    `<w:color w:val="${color}"/>`,
    `<w:sz w:val="${size}"/>`,
    `<w:szCs w:val="${size}"/>`,
  ].join('');
  return `<w:p><w:pPr><w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}"/><w:jc w:val="${align}"/></w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r></w:p>`;
}

function headingXml(text, level = 1) {
  const color = level === 1 ? '0B4F9C' : 'F26522';
  const size = level === 1 ? 28 : 23;
  const border = level === 1 ? '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="F26522"/></w:pBdr>' : '';
  return `<w:p><w:pPr><w:spacing w:before="${level === 1 ? 220 : 160}" w:after="100"/>${border}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r></w:p>`;
}

function bannerXml(title, subtitle) {
  return `<w:tbl>
    <w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="single" w:sz="24" w:color="F26522"/><w:right w:val="none"/></w:tblBorders></w:tblPr>
    <w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid>
    <w:tr><w:tc>
      <w:tcPr><w:tcW w:w="9360" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="0B4F9C"/><w:tcMar><w:top w:w="180" w:type="dxa"/><w:left w:w="220" w:type="dxa"/><w:bottom w:w="180" w:type="dxa"/><w:right w:w="220" w:type="dxa"/></w:tcMar></w:tcPr>
      ${pXml('INSTITUTO SUPERIOR TECNOLÓGICO DE TURISMO Y PATRIMONIO YAVIRAC', { size: 17, color: 'FFD8C2', bold: true, spaceAfter: 40 })}
      ${pXml(title, { size: 30, color: 'FFFFFF', bold: true, spaceAfter: 40 })}
      ${pXml(subtitle, { size: 19, color: 'E2E8F0', spaceAfter: 0 })}
    </w:tc></w:tr>
  </w:tbl>` + pXml('', { spaceAfter: 100 });
}

function cellParagraphs(text, color, bold, size) {
  const lines = String(text).split('\n');
  return lines.map((line, i) => pXml(line, {
    size,
    color,
    bold,
    spaceBefore: 0,
    spaceAfter: i === lines.length - 1 ? 0 : 40,
  })).join('');
}

function tableXml(headers, rows, widths) {
  const totalW = widths.reduce((a, b) => a + b, 0);
  const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  const makeCell = (text, w, fill, color, bold, size = 19) => `<w:tc>
    <w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}<w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr>
    ${cellParagraphs(text, color, bold, size)}
  </w:tc>`;
  const hdrRow = `<w:tr>${headers.map((h, i) => makeCell(h, widths[i], '0B4F9C', 'FFFFFF', true, 19)).join('')}</w:tr>`;
  const body = rows.map((row, ri) => {
    const fill = ri % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    return `<w:tr>${row.map((cell, i) => makeCell(cell, widths[i], fill, '0F172A', false, 18)).join('')}</w:tr>`;
  }).join('');
  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${totalW}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:color="CBD5E1"/>
        <w:left w:val="single" w:sz="6" w:color="CBD5E1"/>
        <w:bottom w:val="single" w:sz="6" w:color="CBD5E1"/>
        <w:right w:val="single" w:sz="6" w:color="CBD5E1"/>
        <w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/>
        <w:insideV w:val="single" w:sz="4" w:color="CBD5E1"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblGrid>${grid}</w:tblGrid>
    ${hdrRow}
    ${body}
  </w:tbl>`;
}

function signatureBlock() {
  return headingXml('Firmas de responsabilidad', 1) +
    pXml('Los integrantes declaramos que la información contenida en este formato refleja el trabajo del equipo para la entrega final del período 2026-2. Imprimir o firmar digitalmente antes de subir al aula virtual.', { spaceAfter: 140 }) +
    tableXml(
      ['Calixto Carrera', 'Diego Pilataxi', 'Emilio Sandoval'],
      [[
        'Product Owner / QA y Doc.\nHorario: 10:30 p. m. a 1:00 a. m.\n\nFirma: ______________________\nC.I.: _______________________\nFecha: ___ / 12 / 2026',
        'Scrum Master / Backend y LOPDP\nHorario: 7:30 p. m. a 10:00 p. m.\n\nFirma: ______________________\nC.I.: _______________________\nFecha: ___ / 12 / 2026',
        'Líder Técnico / Frontend, UX y DevOps\nHorario: 8:00 p. m. a 10:00 p. m.\n\nFirma: ______________________\nC.I.: _______________________\nFecha: ___ / 12 / 2026',
      ]],
      [3120, 3120, 3120]
    );
}

function buildDocx(outPath, body) {
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
  writeZip(outPath, [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rels },
    { name: 'word/document.xml', data: documentXml },
  ]);
  console.log('DOCX:', outPath);
}

const docsDir = path.join(__dirname, '..', 'docs');

buildDocx(
  path.join(docsDir, 'Formato_A1_Ficha_y_Roles.docx'),
  bannerXml('FORMATO A1 · FICHA DEL PROYECTO Y ROLES', 'Proyecto: EnKeBuzBasBosVe · Metodologías de Desarrollo de Software · Período 2026-2') +
  headingXml('1. Datos generales', 1) +
  tableXml(
    ['Campo', 'Detalle'],
    [
      ['Nombre del proyecto', 'EnKeBuzBasBosVe — Movilidad, tarifas y seguridad en el transporte público de Quito'],
      ['Institución / Carrera', 'Instituto Superior Tecnológico de Turismo y Patrimonio Yavirac — Desarrollo de Software'],
      ['Asignatura / Período', 'Metodologías de Desarrollo de Software · Período 2026-2 · Segundo parcial'],
      ['Docente', 'MSc. Diego Yánez'],
      ['Fecha límite de entrega', 'Lunes 21 de diciembre de 2026, 23:59 (aula virtual Moodle)'],
      ['Corredor piloto MVP', 'Parque Inglés – La Marín (conexión bus urbano, Metro, Trolebús y Ecovía)'],
      ['Enlace repositorio GitHub', 'https://github.com/equipo-yavirac/EnKeBuzBasBosVe (actualizar con la URL pública real antes de subir)'],
      ['Enlace tablero Kanban/Scrum', 'https://trello.com/b/Brd8OIJO (tablero público Trello "investigacion": 3 listas, 9 tarjetas)'],
    ],
    [3000, 6360]
  ) +
  headingXml('2. Integrantes, roles y responsabilidades', 1) +
  tableXml(
    ['Integrante', 'Rol Scrum / Técnico', 'Horario de trabajo', 'Responsabilidades clave'],
    [
      ['Calixto Saúl Carrera Vega', 'Product Owner / QA y Documentación', '10:30 p. m. a 1:00 a. m.\n(2 h 30 min)', 'Priorización del Product Backlog, criterios de aceptación, análisis financiero (05), validación de encuesta y redacción del informe final.'],
      ['Diego Armando Pilataxi Sinche', 'Scrum Master / Backend y Seguridad', '7:30 p. m. a 10:00 p. m.\n(2 h 30 min)', 'Facilitación de ceremonias Scrum, seguimiento Kanban/WIP, diseño de API REST, base de datos PostGIS y cumplimiento de la LOPDP.'],
      ['Emilio Alejandro Sandoval Lema', 'Líder Técnico / Frontend, UX y DevOps', '8:00 p. m. a 10:00 p. m.\n(2 h)', 'Prototipo interactivo (6 pantallas), diagramas UML/PlantUML, pruebas TDD (motor de tarifas), arquitectura y despliegue.'],
    ],
    [1750, 2300, 1750, 3560]
  ) +
  headingXml('3. Compromiso de trabajo y canales de comunicación', 1) +
  pXml('El equipo acuerda reunirse dos veces por semana (seguimiento ágil de 20 minutos los lunes y miércoles, más ceremonia de cierre cada dos semanas), mantener actualizado el tablero Kanban con límites WIP (Por hacer / En progreso máx. 3 / Revisión máx. 2 / Hecho), realizar commits incrementales por cada integrante en GitHub y responder revisiones de código en menos de 24 horas. El horario habitual de trabajo es: Calixto Carrera de 10:30 p. m. a 1:00 a. m., Diego Pilataxi de 7:30 p. m. a 10:00 p. m. y Emilio Sandoval de 8:00 p. m. a 10:00 p. m.', { spaceAfter: 120 }) +
  signatureBlock()
);

buildDocx(
  path.join(docsDir, 'Formato_A2_Bitacora_y_Actas.docx'),
  bannerXml('FORMATO A2 · BITÁCORA DE TRABAJO Y ACTAS', 'Proyecto: EnKeBuzBasBosVe · Evidencia de seguimiento metodológico (Scrumban + XP)') +
  headingXml('1. Registro de bitácora del semestre (resumen)', 1) +
  tableXml(
    ['Semana / Fecha', 'Actividad / Ceremonia', 'Participantes', 'Decisiones / Avances logrados', 'Bloqueos / Mitigación'],
    [
      ['Sem. 1–2 (sep. 2026)', 'Definición de problemática y encuesta', 'Calixto, Diego, Emilio', 'Selección del tema transporte público de Quito y fuentes oficiales (AMT, Metro, Primicias).', 'Ninguno.'],
      ['Sem. 3–4 (oct. 2026)', 'Comparación metodológica y Entrega 1', 'Calixto, Diego, Emilio', 'Elección de Scrumban + XP; redacción de RF-01 a RF-23, RNF-01 a RNF-10 y RN-01 a RN-05.', 'Datos abiertos limitados. Se definió un corredor piloto.'],
      ['Sem. 5–6 (oct.–nov.)', 'Sprint 1: arquitectura y backlog', 'Calixto, Diego, Emilio', '18 historias de usuario priorizadas con MoSCoW, esquema PostgreSQL + PostGIS y definición de la Definición de Terminado.', 'Alcance amplio. Se priorizó el MVP.'],
      ['Sem. 7 (nov. 2026)', 'Tablero Kanban y prácticas XP', 'Diego, Emilio, Calixto', 'Configuración WIP (3 en curso, 2 en revisión); TDD del motor de tarifas y sesión de programación en parejas.', 'Prueba inicial en rojo. Se corrigió RN-02.'],
      ['Sem. 8 (nov. 2026)', 'UML con PlantUML, IA y prototipo', 'Emilio, Calixto, Diego', '3 diagramas .puml corregidos tras revisión crítica y prototipo de 6 pantallas.', 'La IA omitió LOPDP y SMS. Se corrigió.'],
      ['Sem. 9–12 (nov.–dic.)', 'Sprints 3–4 y pruebas integradas', 'Calixto, Diego, Emilio', 'Integración de QR simulado, reportes comunitarios y suite de 8 pruebas automatizadas.', 'API de SMS sin cuenta de pago. Se dejó en modo simulado.'],
      ['Sem. 13–16 (dic. 2026)', 'Evaluación financiera y cierre', 'Calixto, Diego, Emilio', 'Reconciliación del Modelo B, plan Excel con fórmulas vivas y verificación de FonQuito y BanEcuador.', 'Revisión final de firmas y subida a Moodle.'],
    ],
    [1450, 1850, 1460, 2700, 1900]
  ) +
  headingXml('2. Actas del Sprint 2 simulado (2 semanas · capacidad 60 h · 21 SP)', 1) +
  tableXml(
    ['Evento Scrum', 'Hallazgos y acuerdos principales', 'Responsables'],
    [
      ['Sprint Planning\n(Día 1)', 'Objetivo: completar la planificación de ruta básica, el cálculo de tarifa con transbordo (RN-02) y el flujo del botón de pánico. Historias comprometidas: HU-01 (5), HU-02 (5), HU-03 (5), HU-06 (3), HU-11 (3) = 21 SP.', 'PO: Calixto\nSM: Diego\nDev: Emilio'],
      ['Daily Scrum\n(Día 5)', 'Avance: 8/21 SP cerrados. Bloqueo: la API de SMS para respaldo sin conexión (RNF-10) requiere verificación bancaria. Decisión: implementar un adaptador simulado en el MVP y documentar Twilio para producción.', 'Diego (bloqueo)\nEmilio (adaptador)'],
      ['Sprint Review\n(Día 10)', 'Incremento demostrado: buscador del corredor Parque Inglés–La Marín, motor tarifario con 8/8 pruebas unitarias en verde y pantalla de alerta de pánico con confirmación de 2 segundos. 21/21 SP aceptados según la Definición de Terminado.', 'Calixto (acepta)\nEquipo completo'],
      ['Retrospectiva\n(Día 10)', 'Qué salió bien: el TDD evitó errores de borde en transbordos mayores a 90 minutos. Qué mejorar: actualizar la tabla de costos con valores exactos ($1.095 frente a $1.100). Acción: unificar la fuente única de verdad entre Excel y PDF.', 'Todo el equipo'],
    ],
    [1800, 5660, 1900]
  ) +
  signatureBlock()
);

buildDocx(
  path.join(docsDir, 'Formato_A3_Registro_Uso_IA.docx'),
  bannerXml('FORMATO A3 · DECLARACIÓN Y REGISTRO DE USO DE IA', 'Proyecto: EnKeBuzBasBosVe · Cumplimiento de integridad académica · Período 2026-2') +
  headingXml('1. Declaración de integridad académica', 1) +
  pXml('El equipo declara de forma transparente el uso de herramientas de inteligencia artificial como apoyo técnico y documental durante el semestre, de acuerdo con la sección 1 de la Guía de Entrega Final. Toda salida generada por IA fue revisada, contrastada con fuentes oficiales y corregida por los integrantes antes de incorporarse al repositorio o al informe final.', { spaceAfter: 120 }) +
  headingXml('2. Registro detallado de uso de IA', 1) +
  tableXml(
    ['Fecha / Fase', 'Herramienta IA', 'Propósito / Prompt resumido', 'Qué generó la IA', 'Revisión y corrección del equipo'],
    [
      ['Sem. 8\n(UML)', 'Asistente IA\n(Gemini / LLM)', 'Generar borradores PlantUML de casos de uso, actividades y secuencia para la movilidad de Quito.', '3 diagramas .puml iniciales con un flujo genérico de mapas y alertas.', 'Se detectaron 6 errores (ver sección 5.4 del PDF): se añadieron los actores Contacto y Admin, las relaciones <<include>> y <<extend>>, el respaldo SMS (RNF-10), la confirmación contra falsas alarmas y la anonimización LOPDP.'],
      ['Sem. 9–12\n(Pruebas)', 'Asistente IA\n(Gemini / LLM)', 'Proponer casos de prueba unitaria TDD para el motor tarifario de los modelos A, B, C y D.', 'Esqueleto de pruebas en Node.js (node:test).', 'Se corrigió el cálculo de borde (90 minutos exactos frente a 95 minutos en el Modelo A), se verificaron los valores de tope y piso ($0,40–$0,90) y se ejecutaron las pruebas reales (8/8 aprobadas).'],
      ['Sem. 14–16\n(Finanzas)', 'Asistente IA\n(Gemini / LLM)', 'Auditar fórmulas de VAN, TIR, período de recuperación, ROI y consistencia entre el borrador previo y el Excel.', 'Script de verificación numérica en Node.js y generación del libro .xlsx con 8 hojas y fórmulas vivas.', 'El equipo reconcilió los supuestos hacia el modelo operativo simplificado (OPEX exacto $1.095/mes, churn marcado como NO OBSERVADO / pendiente de piloto, LTV/CAC pendientes de churn, VAN simplificado Base −$3.601 / Optimista +$50.215 y hoja Origen_Publicado para trazabilidad).'],
      ['Sem. 15–16\n(Fondos)', 'Búsqueda web\nasistida', 'Verificar vigencia y requisitos 2026 de FonQuito, BanEcuador y CONAFIPS.', 'Resumen de requisitos con enlaces oficiales: conquito.org.ec, banecuador.fin.ec y finanzaspopulares.gob.ec.', 'Se verificó que FonQuito 2026 cerró en abril (preparar 2027) y que el Crédito Joven Productivo está vigente (22 a 29 años, título SENESCYT, tasa 15%).'],
      ['Sem. 16\n(Maquetación)', 'Asistente IA\n(Gemini / LLM)', 'Estructurar el prototipo HTML de 6 pantallas, las plantillas A1 a A4 y el PDF consolidado según la guía.', 'Código HTML, CSS y SVG del prototipo, e informe final con estilos de Yavirac.', 'El equipo revisa los datos personales, completa las URL públicas de GitHub y Trello, imprime y firma los anexos, y explica cada sección.'],
    ],
    [1250, 1300, 1950, 1900, 2960]
  ) +
  headingXml('3. Compromiso de dominio del proyecto', 1) +
  pXml('Cada integrante confirma que comprende y puede explicar de manera individual la arquitectura, el motor de tarifas y sus pruebas, los tres diagramas PlantUML corregidos, las fórmulas financieras del archivo 05 y los requisitos de las fuentes de financiamiento seleccionadas.', { spaceAfter: 120 }) +
  signatureBlock()
);

buildDocx(
  path.join(docsDir, 'Formato_A4_Cierre_y_Firmas.docx'),
  bannerXml('FORMATO A4 · ACTA DE CIERRE, VERIFICACIÓN Y FIRMAS', 'Proyecto: EnKeBuzBasBosVe · Entrega final · Segundo parcial 2026-2') +
  headingXml('1. Lista de verificación previa a la subida (sección 6 de la guía)', 1) +
  tableXml(
    ['N.°', 'Requisito de la Guía de Entrega Final', 'Estado', 'Responsable / Observación'],
    [
      ['1', 'El PDF Equipo_EnKeBuzBasBosVe_EntregaFinal.pdf contiene todas las secciones en orden, índice y numeración de página.', 'Completado', 'Calixto Carrera'],
      ['2', 'El enlace al repositorio GitHub abre sin permisos, el README explica cómo usarlo y hay commits de los 3 integrantes.', 'Por verificar al subir', 'Diego / Emilio (subir la carpeta a GitHub público)'],
      ['3', 'El plan financiero (05_Plan_Financiero_EnKeBuzBasBosVe.xlsx) cuadra al 100% con las cifras del PDF.', 'Completado', 'Calixto Carrera (fórmulas vivas verificadas)'],
      ['4', 'Los formatos A1, A2, A3 y A4 están completos y firmados por los tres integrantes.', 'Falta firma física o digital', 'Todos los integrantes'],
      ['5', 'Los archivos .puml de la carpeta uml/ compilan correctamente, sin errores de sintaxis.', 'Completado', 'Emilio Sandoval (4 archivos .puml)'],
      ['6', 'El tablero (Trello, GitHub Projects o similar) tiene enlace público incluido en el texto de envío.', 'Completado', 'Diego Pilataxi (público en https://trello.com/b/Brd8OIJO)'],
      ['7', 'Cada integrante sube los mismos archivos desde su propia cuenta de Moodle antes del lunes 21/12/2026, 23:59.', 'Pendiente de envío', 'Calixto, Diego y Emilio'],
    ],
    [550, 4800, 1750, 2260]
  ) +
  headingXml('2. Resumen de entregables consolidados', 1) +
  tableXml(
    ['Archivo entregable', 'Descripción', 'Ubicación'],
    [
      ['Equipo_EnKeBuzBasBosVe_EntregaFinal.pdf', 'Informe final completo con análisis, expediente ágil, UML, prototipo, finanzas, fondos y anexos.', 'docs/'],
      ['05_Plan_Financiero_EnKeBuzBasBosVe.xlsx', 'Libro Excel editable de 8 hojas con fórmulas vivas (=SUM, =IRR, =IF, =ROUNDUP) y hoja Origen_Publicado.', 'docs/'],
      ['Formato_A1 a A4 (.docx)', 'Formatos oficiales editables, listos para firmar y adjuntar en Moodle.', 'docs/'],
      ['01 a 04 (.puml)', 'Diagramas de casos de uso, actividades, secuencia y arquitectura en PlantUML.', 'uml/'],
      ['prototipo/index.html', 'Prototipo móvil interactivo de 6 pantallas, coherente con el Product Backlog.', 'prototipo/'],
      ['src/tarifaEngine.js + .test.js', 'Motor de tarifas (modelos A, B, C y D) y 8 pruebas unitarias TDD (100% aprobadas).', 'src/'],
    ],
    [3200, 4660, 1500]
  ) +
  signatureBlock()
);
