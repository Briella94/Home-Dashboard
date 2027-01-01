// Rebuild the classic script without changing its execution order or global scope.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const sources = [
  "src/shared/wake-lock.js",
  "src/tabs/instellingen-profielen.js",
  "src/tabs/agenda-gegevens.js",
  "src/tabs/instellingen-categorieen.js",
  "src/shared/google-agenda.js",
  "src/tabs/agenda-roosters.js",
  "src/tabs/recepten-maaltijden.js",
  "src/tabs/agenda-weergave.js",
  "src/tabs/kinderen-oppas.js",
  "src/tabs/agenda-navigatie.js",
  "src/tabs/dashboard-weer.js",
  "src/shared/schermweergave.js",
  "src/tabs/adresboek.js",
  "src/tabs/recepten-opslag.js",
  "src/shared/tabbladen.js",
  "src/tabs/recepten.js",
  "src/tabs/agenda.js",
  "src/tabs/dashboard.js",
  "src/tabs/dashboard-radio.js",
  "src/tabs/dashboard-overzicht.js",
  "src/tabs/recepten-import.js",
  "src/shared/updates.js",
  "src/shared/synchronisatie.js",
  "src/shared/start.js"
];
const output = '\n' + sources.map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('');
const target = path.join(root, 'dashboard-app.js');
if (process.argv.includes('--check')) {
  if (fs.readFileSync(target, 'utf8') !== output) {
    console.error('dashboard-app.js is out of date; run node scripts/build-dashboard.cjs');
    process.exitCode = 1;
  }
} else {
  fs.writeFileSync(target, output);
}
