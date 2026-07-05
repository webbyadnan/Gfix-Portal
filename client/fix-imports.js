import fs from 'fs';
import path from 'path';

function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach(f => {
    let dirPath = path.join(dir, f);
    let isDirectory = fs.statSync(dirPath).isDirectory();
    isDirectory ? 
      walkDir(dirPath, callback) : callback(path.join(dir, f));
  });
}

walkDir('./src/pages', function(filePath) {
  if (filePath.endsWith('.tsx')) {
    let content = fs.readFileSync(filePath, 'utf-8');
    
    // Check if it has a loading div
    if (content.includes('<TableSkeleton />') && !content.includes('import { TableSkeleton }')) {
      const depth = filePath.split(path.sep).length - 3; 
      const relativePath = depth === 1 ? '../../components/ui/Skeleton' : '../../../components/ui/Skeleton';
      content = `import { TableSkeleton } from '${relativePath}';\n` + content;
      fs.writeFileSync(filePath, content);
      console.log('Fixed import for', filePath);
    }
  }
});
