# EnKeBuzBasBosVe

**Proyecto Final · Metodologías de Desarrollo de Software (Período 2026-2)**  
**Instituto Superior Tecnológico de Turismo y Patrimonio Yavirac** — Carrera de Desarrollo de Software  
**Docente:** MSc. Diego Yánez  

## Integrantes y Roles

| Integrante | Rol en el equipo | Horario de trabajo | Responsabilidades principales |
|---|---|---|---|
| **Calixto Saúl Carrera Vega** | Product Owner / QA y Documentación | 10:30 p. m. a 1:00 a. m. (2 h 30 min) | Gestión del Product Backlog, criterios de aceptación, análisis financiero, documentación final y validación con usuarios |
| **Diego Armando Pilataxi Sinche** | Scrum Master / Backend y Seguridad | 7:30 p. m. a 10:00 p. m. (2 h 30 min) | Facilitación de ceremonias Scrum, tablero Kanban, arquitectura backend/API, seguridad y cumplimiento LOPDP |
| **Emilio Alejandro Sandoval Lema** | Líder Técnico / Frontend UI/UX y DevOps | 8:00 p. m. a 10:00 p. m. (2 h) | Prototipado en Figma/HTML, desarrollo de interfaz, pruebas automatizadas (TDD), diagramas UML/PlantUML y despliegue |

## Descripción

Aplicación web/móvil orientada a la ciudadanía de Quito para **planificar rutas de transporte público con transbordos** (buses urbanos, Metro, Trolebús y Ecovía), **estimar el costo del viaje** bajo cuatro modelos tarifarios configurables (plana con transbordo, zonas, kilometraje y suscripción), **mejorar la seguridad personal** (botón de pánico, viaje compartido y reportes comunitarios) y **simular pagos digitales mediante código QR**.

## Estructura del repositorio

```text
EnKeBuzBasBosVe/
├── README.md
├── .gitignore
├── docs/
│   ├── Equipo_EnKeBuzBasBosVe_EntregaFinal.pdf   # Documento final consolidado
│   ├── 05_Plan_Financiero_EnKeBuzBasBosVe.xlsx   # Plan financiero editable (fórmulas vivas)
│   ├── Formato_A1_Ficha_y_Roles.docx              # Anexo A1 editable
│   ├── Formato_A2_Bitacora_y_Actas.docx           # Anexo A2 editable
│   ├── Formato_A3_Registro_Uso_IA.docx            # Anexo A3 editable
│   └── Formato_A4_Cierre_y_Firmas.docx            # Anexo A4 editable
├── uml/
│   ├── 01_casos_de_uso.puml                       # Diagrama UML de Casos de Uso
│   ├── 02_actividades_planificar_ruta.puml        # Diagrama UML de Actividades
│   ├── 03_secuencia_boton_panico.puml             # Diagrama UML de Secuencia
│   └── 04_arquitectura_sistema.puml               # Diagrama de Arquitectura
├── prototipo/
│   └── index.html                                 # Prototipo interactivo (6 pantallas)
└── src/
    ├── tarifaEngine.js                            # Motor de tarifas (Modelos A, B, C y D)
    └── tarifaEngine.test.js                       # Pruebas automatizadas TDD (node --test)
```

## Enlaces del proyecto

- **Tablero Kanban/Scrum (Trello público):** https://trello.com/b/Brd8OIJO (3 listas, 9 tarjetas)
- **Repositorio (publicar en GitHub, enlace por actualizar):** https://github.com/equipo-yavirac/EnKeBuzBasBosVe
- **Encuesta aplicada (evidencia):** piloto n = 26 (marzo de 2026). Consolidado de resultados en el Anexo A del PDF; la hoja de respuestas original se conserva como respaldo del equipo (no se publica por contener correos personales).

## Cómo ejecutar o abrir el proyecto

### 1. Abrir el prototipo interactivo
Abra `prototipo/index.html` directamente en cualquier navegador moderno (Chrome, Edge o Firefox) o con la extensión *Live Server* de VS Code. No requiere instalación de dependencias ni servidor backend.

### 2. Ejecutar las pruebas unitarias TDD del motor de tarifas
Requiere **Node.js 18+** (probado en Node.js v26.13.0):

```bash
node --test src/tarifaEngine.test.js
```

### 3. Compilar los diagramas PlantUML
Con PlantUML instalado localmente, en el servidor oficial de PlantUML o mediante la extensión *PlantUML* de VS Code:

```bash
plantuml uml/*.puml
```

## Licencia

Proyecto académico desarrollado en el Instituto Superior Tecnológico de Turismo y Patrimonio Yavirac (2026). Todos los derechos reservados por sus autores.
