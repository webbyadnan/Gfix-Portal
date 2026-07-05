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

  // Replace page layouts
  content = content.replace(
    /className="flex h-screen bg-slate-50 dark:bg-slate-950"/g,
    'className="app-shell"'
  );
  content = content.replace(
    /className="flex-1 flex flex-col min-w-0 overflow-y-auto"/g,
    'className="main-content"'
  );
  content = content.replace(
    /className="p-6 md:p-8 max-w-\[1600px\] mx-auto w-full"/g,
    'className="page-area"'
  );
  content = content.replace(
    /className="p-6 md:p-8 max-w-7xl mx-auto w-full"/g,
    'className="page-area"'
  );

  // Remove overrides from Card
  // Replace: <Card className="... bg-white dark:bg-slate-900 ..."
  // We want to remove bg-white, dark:bg-slate-900, border-slate-200, dark:border-slate-800
  content = content.replace(/bg-white dark:bg-slate-900/g, 'bg-card text-card-foreground');
  content = content.replace(/bg-white dark:bg-slate-950/g, 'bg-card text-card-foreground');
  content = content.replace(/border-slate-200 dark:border-slate-800/g, 'border-border');
  content = content.replace(/border-slate-100 dark:border-slate-800/g, 'border-border');
  content = content.replace(/border-slate-100 dark:border-slate-800\/60/g, 'border-border');
  
  // Replace text colors that override theme
  content = content.replace(/text-slate-900 dark:text-white/g, 'text-foreground');
  content = content.replace(/text-slate-500/g, 'text-muted-foreground');
  content = content.replace(/dark:text-slate-400/g, 'dark:text-muted-foreground');
  content = content.replace(/bg-slate-50 dark:bg-slate-900\/50/g, 'bg-secondary/50');
  content = content.replace(/bg-slate-50\/50 dark:bg-slate-900\/50/g, 'bg-secondary/30');

  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated: ${path.relative(directoryPath, filePath)}`);
  }
});
