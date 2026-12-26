'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { filesApi, type DocumentPayload } from '@/lib/api/files';
import { t } from '@/lib/i18n';
import { apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { Action } from '@/components/ui/action-menu';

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

const useMakePdf = () => useMutation({
  mutationFn: makePdf,
  onError: (e: Error) => toast.error(apiError(e, 'response' in e ? undefined : e.message)),
});

/** The same as an action of a row: `pdf({ type: 'invoice', source_id })`. */
export function usePdfAction() {
  const make = useMakePdf();
  return (document: DocumentPayload): Action => ({
    icon: 'picture_as_pdf', label: t('Download as PDF'),
    loading: make.isPending && make.variables?.source_id === document.source_id,
    onSelect: () => make.mutate(document),
  });
}

export function PdfButton({ document }: { document: DocumentPayload }) {
  const make = useMakePdf();

  return (
    <Button type="button" variant="outline" className="print:hidden" title={t('Download as PDF')} loading={make.isPending} onClick={() => make.mutate(document)}>
      <Icon name="picture_as_pdf" />{make.isPending ? t('Preparing…') : t('PDF')}
    </Button>
  );
}
