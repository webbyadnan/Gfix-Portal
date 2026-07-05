import { useState } from 'react';
import { Dialog, DialogContent } from '../ui/dialog';
import { FileText, ExternalLink, Download } from 'lucide-react';
import { Button } from '../ui/button';

export function isImage(fileName: string) {
  return /\.(jpg|jpeg|png|webp|avif|gif|svg)$/i.test(fileName);
}

interface Attachment {
  id: string;
  fileName: string;
  fileUrl?: string | null;
  driveLink?: string | null;
}

export function AttachmentItem({ att }: { att: Attachment }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const imagePreview = att.fileUrl && isImage(att.fileName);

  return (
    <>
      <div 
        className="flex items-center gap-3 p-2 pr-3 bg-slate-50 dark:bg-slate-800/30 rounded-lg border border-border group cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors" 
        onClick={() => {
          if (imagePreview) {
            setPreviewOpen(true);
          } else if (att.fileUrl) {
            window.open(att.fileUrl, '_blank', 'noopener noreferrer');
          } else if (att.driveLink) {
            window.open(att.driveLink, '_blank', 'noopener noreferrer');
          }
        }}
      >
        {imagePreview ? (
           <div className="w-10 h-10 rounded overflow-hidden bg-slate-200 dark:bg-slate-700 shrink-0 border border-slate-200 dark:border-slate-700">
             <img src={att.fileUrl!} alt={att.fileName} className="w-full h-full object-cover" />
           </div>
        ) : (
          <div className="w-10 h-10 rounded flex items-center justify-center bg-slate-200/50 dark:bg-slate-800 shrink-0 text-slate-500 dark:text-slate-400">
             <FileText size={20} />
          </div>
        )}
        
        <div className="flex-1 min-w-0">
           <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{att.fileName}</p>
           <p className="text-xs text-muted-foreground mt-0.5 truncate">
             {imagePreview ? 'Image • Click to preview' : att.driveLink ? 'Google Drive Link' : 'File document'}
           </p>
        </div>
        
        <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
          {att.fileUrl && !imagePreview && (
            <a href={att.fileUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 bg-white dark:bg-slate-700 shadow-sm border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-600 rounded text-slate-700 dark:text-slate-200 transition-colors" onClick={e => e.stopPropagation()} title="Open in new tab">
              <ExternalLink size={14} />
            </a>
          )}
          {att.driveLink && (
            <a href={att.driveLink} target="_blank" rel="noopener noreferrer" className="p-1.5 bg-white dark:bg-slate-700 shadow-sm border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-600 rounded text-slate-700 dark:text-slate-200 transition-colors" onClick={e => e.stopPropagation()} title="Open Drive Link">
              <ExternalLink size={14} />
            </a>
          )}
        </div>
      </div>
      
      {imagePreview && (
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent className="max-w-5xl bg-transparent border-none shadow-none p-0 flex flex-col items-center justify-center">
            <div className="w-full flex justify-end mb-2">
               <a href={att.fileUrl!} download={att.fileName} target="_blank" rel="noopener noreferrer">
                 <Button variant="secondary" size="sm" className="gap-1.5 bg-black/60 hover:bg-black/80 text-white border-none backdrop-blur-md">
                    <Download size={14} /> Download Image
                 </Button>
               </a>
            </div>
            <img src={att.fileUrl!} alt={att.fileName} className="max-w-full max-h-[85vh] object-contain rounded-md shadow-2xl bg-black/20" />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
