const fs = require('fs');
const path = require('path');

function searchInDir(dir, terms) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (file === 'node_modules' || file === '.next' || file === '.git') continue;
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      searchInDir(fullPath, terms);
    } else if (file.endsWith('.ts') || file.endsWith('.tsx') || file.endsWith('.js')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      for (const term of terms) {
        if (content.includes(term)) {
          console.log(`Found "${term}" in: ${fullPath}`);
        }
      }
    }
  }
}

searchInDir('C:/xampp/htdocs/Bendo.ca/src', ['mockListings', 'MOCK_PROPERTIES', 'Silverwood', 'Skyline', 'fallback']);
