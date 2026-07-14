import { useState } from 'react';
import { Dialog, DialogContent } from '../ui/dialog';
import { FileText, ExternalLink, Download, X, Trash2 } from 'lucide-react';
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

export function AttachmentItem({ att, onDelete }: { att: Attachment; onDelete?: (id: string) => void }) {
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
        
        <div className="att-actions flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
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
          {onDelete && (
            <button className="p-1.5 bg-white dark:bg-slate-700 shadow-sm border border-slate-200 dark:border-slate-600 hover:bg-red-50 dark:hover:bg-red-900/30 hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800 rounded text-slate-700 dark:text-slate-200 transition-colors" onClick={(e) => { e.stopPropagation(); onDelete(att.id); }} title="Remove attachment">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
      
      {imagePreview && (
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent showCloseButton={false} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100vh', maxWidth: '100vw', maxHeight: '100vh', background: 'transparent', border: 'none', boxShadow: 'none', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: 'none' }}>
            <div style={{ position: 'relative', display: 'inline-flex', maxWidth: '100%', maxHeight: '100%' }}>
              {/* Close button */}
              <button onClick={() => setPreviewOpen(false)} style={{ position: 'absolute', top: 8, right: 8, zIndex: 60, width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, background: 'rgba(0,0,0,0.5)', color: '#fff', border: 'none', cursor: 'pointer', backdropFilter: 'blur(4px)' }}>
                <X size={20} />
              </button>

              <div className="inline-flex relative group" style={{ maxWidth: '100%', maxHeight: '100%' }}>
                <img src={att.fileUrl!} alt={att.fileName} style={{ maxWidth: '100%', maxHeight: '100vh', width: 'auto', height: 'auto', objectFit: 'contain' }} className="rounded-md shadow-2xl" />
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button variant="secondary" size="sm" className="gap-1.5 bg-black/60 hover:bg-black/80 text-white border-none backdrop-blur-md shadow-lg" onClick={async (e) => { e.stopPropagation(); try { const res = await fetch(att.fileUrl!); const blob = await res.blob(); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = att.fileName; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); } catch { window.open(att.fileUrl!, '_blank'); } }}>
                    <Download size={14} /> Download Image
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
