const fs = require('fs');
const path = require('path');

function searchInDir(dir, searchStr) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (file === 'node_modules' || file === '.next' || file === '.git') continue;
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      searchInDir(fullPath, searchStr);
    } else if (file.endsWith('.ts') || file.endsWith('.js') || file.endsWith('.sql') || file.endsWith('.json')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes(searchStr)) {
        console.log(`Found in: ${fullPath}`);
      }
    }
  }
}

searchInDir('C:/xampp/htdocs/Bendo.ca/src', 'auth_rate_limits');
searchInDir('C:/xampp/htdocs/Bendo.ca/database', 'auth_rate_limits');
