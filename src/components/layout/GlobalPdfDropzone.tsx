'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { setPendingDroppedFile } from '@/lib/pending-pdf-drop';

export function GlobalPdfDropzone() {
  const router = useRouter();
  const pathname = usePathname();
  const [dragging, setDragging] = useState(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files'));

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setDragging(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      dragDepthRef.current = 0;
      setDragging(false);
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();

      const file = e.dataTransfer.files[0];
      if (!file) return;
      const lower = file.name.toLowerCase();
      const isSupported =
        file.type === 'application/pdf' ||
        file.type.startsWith('image/') ||
        lower.endsWith('.pdf') ||
        lower.endsWith('.png') ||
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.webp');

      if (!isSupported) {
        toast.error('Déposez un fichier PDF ou une image (PNG/JPG).');
        return;
      }

      setPendingDroppedFile(file);
      if (pathname === '/import') {
        window.dispatchEvent(new CustomEvent('avelonn:pdf-dropped'));
      } else {
        router.push('/import');
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [pathname, router]);

  if (!dragging) return null;

  return (
    <div
      aria-live="polite"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[var(--bg-canvas)]/90 p-6 backdrop-blur-[2px]"
    >
      <div className="flex max-w-md flex-col items-center rounded-[6px] border-2 border-dashed border-[var(--brand-accent)] bg-[var(--bg-surface)] px-10 py-10 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
          <FileUp className="h-5 w-5" strokeWidth={1.5} />
        </div>
        <p className="mt-3 text-sm font-semibold text-[var(--ink-primary)]">
          Déposez votre PDF pour lancer l’analyse
        </p>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
          Extraction IA Vision · PDF, PNG ou JPG
        </p>
      </div>
    </div>
  );
}
