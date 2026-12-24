'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { filesApi, type DocumentPayload } from '@/lib/api/files';
import { t } from '@/lib/i18n';
import { apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';

const TRIES = 20;
const wait = () => new Promise((resolve) => setTimeout(resolve, 1500));

/** The API makes the file in the background, so this asks until it is ready. */
async function makePdf(payload: DocumentPayload) {
  let file = await filesApi.createDocument(payload);
  for (let i = 0; file.status === 'pending' && i < TRIES; i++) {
    await wait();
    file = await filesApi.getDocument(file.id);
  }
  if (file.status === 'pending') {
    throw new Error(t('The PDF is still waiting. The program that makes files (the queue worker) may not be running — ask your system administrator.'));
  }
  if (file.status === 'failed') throw new Error(t('Could not make the PDF. Try again.'));
  await filesApi.downloadDocument(file);
}

export function PdfButton({ document, size, variant = 'outline' }: {
  document: DocumentPayload;
  size?: 'sm' | 'default';
  variant?: 'outline' | 'ghost';
}) {
  const make = useMutation({
    mutationFn: () => makePdf(document),
    onError: (e: Error) => toast.error(apiError(e, 'response' in e ? undefined : e.message)),
  });

  return (
    <Button type="button" size={size} variant={variant} className="print:hidden" title={t('Download as PDF')} disabled={make.isPending} onClick={() => make.mutate()}>
      {make.isPending ? t('Preparing…') : t('PDF')}
    </Button>
  );
}
