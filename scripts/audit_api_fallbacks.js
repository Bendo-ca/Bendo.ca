const fs = require('fs');
const path = require('path');

function scan(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (file === 'node_modules' || file === '.next' || file === '.git') continue;
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scan(fullPath);
    } else if (file.endsWith('.ts') || file.endsWith('.tsx')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes('@/models')) {
        const hasFallback = content.includes('mongoose.connection.readyState');
        const relative = path.relative('C:/xampp/htdocs/Bendo.ca/src', fullPath);
        if (!hasFallback) {
          console.log(`[NEEDS_FALLBACK] ${relative}`);
        } else {
          console.log(`[OK_FALLBACK]    ${relative}`);
        }
      }
    }
  }
}

console.log("=== AUDIT DES ROUTES API IMPORTING @/models ===");
scan('C:/xampp/htdocs/Bendo.ca/src/app/api');
