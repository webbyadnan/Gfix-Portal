const fs = require('fs');
const path = require('path');

const directoryPath = path.join(__dirname, '../src/pages');

function walkDir(currentDirPath, callback) {
  fs.readdirSync(currentDirPath).forEach((name) => {
    const filePath = path.join(currentDirPath, name);
    const stat = fs.statSync(filePath);
    if (stat.isFile()) {
      if (filePath.endsWith('.tsx')) {
        callback(filePath);
      }
    } else if (stat.isDirectory()) {
      walkDir(filePath, callback);
    }
  });
}

walkDir(directoryPath, (filePath) => {
  let content = fs.readFileSync(filePath, 'utf8');
  let originalContent = content;

  // Pattern: <main className="p-6 md:p-8 max-w-[1200px] mx-auto w-full">
  // Pattern with extra classes: <main className="p-6 md:p-8 max-w-4xl mx-auto w-full space-y-6">
  const regex = /<main className="p-6 md:p-8 max-w-(\[?\w+\]?) mx-auto w-full\s*(.*?)"\s*>/g;

  if (regex.test(content)) {
    content = content.replace(regex, (match, maxWidth, extraClasses) => {
      const trimmedExtra = extraClasses.trim();
      const divClass = `max-w-${maxWidth} mx-auto w-full${trimmedExtra ? ' ' + trimmedExtra : ''}`;
      return `<main className="page-area">\n          <div className="${divClass}">`;
    });

    // Replace the corresponding closing tag </main>
    // Assuming single main per page
    content = content.replace(/<\/main>/g, '          </div>\n        </main>');
  }

  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated layout for: ${path.relative(directoryPath, filePath)}`);
  }
});
