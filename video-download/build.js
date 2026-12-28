// Macht aus bookmarklet.js die einzeilige javascript:-URL und setzt sie ins README.
const fs = require('fs');
const path = require('path');
const file = (n) => path.join(__dirname, n);

const src = fs.readFileSync(file('bookmarklet.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const code = src.split('\n').map((l) => l.trim()).filter(Boolean).join(' ');
if (/[#%]/.test(code)) throw new Error('Raute oder Prozentzeichen im Code');
new Function(code); // Syntaxcheck

const url = 'javascript:' + code;
fs.writeFileSync(file('bookmarklet.txt'), url + '\n');
const readme = fs.readFileSync(file('README.md'), 'utf8');
fs.writeFileSync(
  file('README.md'),
  readme.replace(/```text\n[\s\S]*?```/, () => '```text\n' + url + '\n```'),
);
console.log(url.length + ' Zeichen');
