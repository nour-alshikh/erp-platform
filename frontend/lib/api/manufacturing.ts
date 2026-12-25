import client from './client';

interface Item { id: number; name: string; sku: string | null; unit_of_measure: string }

/** What `qty` units of a product are made of. The costs are estimates, by the stock of today. */
export interface Bom {
  id: number;
  product: Item & { selling_price: number };
  qty: number;
  /** Work on the whole quantity, in cents. */
  labour_cost: number;
  notes: string | null;
  material_cost: number;
  unit_cost: number;
  /** How many units the free materials in all warehouses are enough for. */
  can_make: number;
  lines: { product: Item; qty: number; unit_cost: number; available: number }[];
}

export interface ManufacturingOrderLine {
  id: number;
  product: Item;
  qty: number;
  /** These two are null until the order is done. */
  used_qty: number | null;
  cost: number | null;
  /** Only while it is planned: what its warehouse has, and how much of that this order may use. */
  on_hand: number | null;
  available: number | null;
}

export interface ManufacturingOrder {
  id: number;
  number: string;
  product: Item;
  warehouse: { id: number; name: string };
  qty: number;
  date: string;
  status: 'planned' | 'done' | 'cancelled';
  /** While it is planned, others cannot take its materials. */
  reserve_materials: boolean;
  labour_cost: number;
  notes: string | null;
  /** The rest is null until the order is done. */
  done_on: string | null;
  produced_qty: number | null;
  material_cost: number | null;
  total_cost: number | null;
  unit_cost: number | null;
  journal_entry_id: number | null;
  /** Only when one order is asked for. */
  lines?: ManufacturingOrderLine[];
}

export interface BomPayload { product_id: number; qty: number; labour_cost: number; notes: string | null; lines: { product_id: number; qty: number }[] }
export interface OrderPayload { product_id: number; warehouse_id: number; qty: number; date: string; reserve_materials: boolean; notes: string | null }
export interface FinishPayload { date: string; produced_qty: number; labour_cost: number; lines: { id: number; used_qty: number }[] }

const act = (action: 'cancel' | 'undo') => (id: number) =>
  client.post<{ data: ManufacturingOrder }>(`/manufacturing/orders/${id}/${action}`, {}).then((r) => r.data.data);
const save = <T>(url: string, id: number | undefined, data: unknown) =>
  (id ? client.put<{ data: T }>(`${url}/${id}`, data) : client.post<{ data: T }>(url, data)).then((r) => r.data.data);

export const manufacturingApi = {
  saveBom: ({ id, data }: { id?: number; data: BomPayload }) => save<Bom>('/manufacturing/boms', id, data),
  removeBom: (id: number) => client.delete(`/manufacturing/boms/${id}`),
  order: (id: number) => client.get<{ data: ManufacturingOrder }>(`/manufacturing/orders/${id}`).then((r) => r.data.data),
  saveOrder: ({ id, data }: { id?: number; data: OrderPayload }) => save<ManufacturingOrder>('/manufacturing/orders', id, data),
  finish: ({ id, data }: { id: number; data: FinishPayload }) => client.post<{ data: ManufacturingOrder }>(`/manufacturing/orders/${id}/finish`, data).then((r) => r.data.data),
  undo: act('undo'),
  cancel: act('cancel'),
};
