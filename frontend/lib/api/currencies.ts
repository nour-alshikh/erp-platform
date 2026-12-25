import client from './client';

export interface CurrencyPayload {
  /** Only when adding: documents hold the code. */
  code?: string;
  name: string;
  /** How much of the company's currency one unit is worth. */
  exchange_rate: number;
}

/** A currency other than the company's own. */
export interface Currency extends Required<CurrencyPayload> {
  id: number;
  updated_at: string;
}

export const currenciesApi = {
  list: () => client.get<{ data: Currency[] }>('/accounting/currencies').then((r) => r.data.data),
  save: (id: number | null, data: CurrencyPayload) =>
    (id ? client.put(`/accounting/currencies/${id}`, data) : client.post('/accounting/currencies', data)),
  delete: (id: number) => client.delete(`/accounting/currencies/${id}`),
};
