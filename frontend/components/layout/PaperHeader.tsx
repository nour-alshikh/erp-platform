import { t } from '@/lib/i18n';
import type { ReactNode } from 'react';

/** Top of a printed page: the company on one side, the document on the other. */
export function PaperHeader({ company, title, children }: {
  company?: { name: string; address: string | null; logo: string | null; tax_number?: string | null };
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-start gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
        {company?.logo && <img src={company.logo} alt="" className="max-h-16 max-w-32 object-contain" />}
        <div>
          <p className="text-lg font-bold">{company?.name}</p>
          <p className="text-sm text-muted-foreground whitespace-pre-line"><bdi>{company?.address}</bdi></p>
          {company?.tax_number && <p className="text-sm text-muted-foreground">{t('Tax No. {taxNumber}', { taxNumber: company.tax_number })}</p>}
        </div>
      </div>
      <div className="text-end">
        <h1 className="text-xl font-bold">{title}</h1>
        {children}
      </div>
    </div>
  );
}

/** A label and an amount on one line. */
export function AmountRow({ label, value, bold }: { label: ReactNode; value: ReactNode; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-1 ${bold ? 'font-bold border-t' : ''}`}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}
