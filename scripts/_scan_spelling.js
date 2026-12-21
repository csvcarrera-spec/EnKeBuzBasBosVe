const fs = require('fs');
const files = ['build_pdf.js', 'build_xlsx.js', 'build_docx.js'];
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  const words = text.match(/[A-Za-zÁÉÍÓÚáéíóúÑñÜü?]{4,}/g) || [];
  const bad = new Set();
  for (const w of words) {
    if (w.includes('?')) bad.add(w);
    if (!/[aeiouáéíóúAEIOUÁÉÍÓÚ]/.test(w) && !/^(HTML|CSS|SVG|XML|HTTP|JSON|TODO|NULL|TRUE|FALSE|YYYY|USD|WIP|TDD|API|SMS|QR|MVP|RNF|SP|LOPDP|SENESCYT|GPS|OPEX|CAPEX|VAN|TIR|ROI|WACC|CAC|NPM|IRR|NPV|POST|GIS|SQL|REST|UX|QA|PDF|DOCX|XLSX|UML|XP|CI|ID|URL)$/i.test(w)) {
      bad.add(w);
    }
    if (/cion\b|sion\b|ia\b/.test(w) && !/[áéíóú]/.test(w) && /^(Documentac|Priorizac|consolidac|verificac|secc|pagina|metodolog|instituc|evaluac|planificac|aplicac|movil|publico|tecnico|lider|credito|ingles|marin|boton|panico|disposic|conclus|conversion|utiles|maximo)/i.test(w)) {
      bad.add(w);
    }
  }
  console.log('\n== ' + f + ' ==');
  console.log([...bad].sort().join('\n'));
}
