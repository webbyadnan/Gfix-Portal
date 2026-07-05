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
    const loadingRegex = /<div[^>]*>Loading[^<]*<\/div>/gi;
    if (loadingRegex.test(content)) {
      // Replace with TableSkeleton
      content = content.replace(loadingRegex, '<TableSkeleton />');
      
      // Add import
      if (!content.includes('TableSkeleton')) {
        // Find depth for import
        const depth = filePath.split(path.sep).length - 3; // 'src/pages/ceo/file.tsx' -> 4 - 3 = 1 -> '../'
        const relativePath = depth === 1 ? '../../components/ui/Skeleton' : '../../../components/ui/Skeleton';
        content = `import { TableSkeleton } from '${relativePath}';\n` + content;
      }
      
      fs.writeFileSync(filePath, content);
      console.log('Updated', filePath);
    }
  }
});
