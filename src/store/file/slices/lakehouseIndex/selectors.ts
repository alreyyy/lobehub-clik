// [clikhub] Selectors for the lakehouse index slice — used by the chip
// component to derive its display state from the store.
import { type FileStore } from '../../store';
import { type LakehouseIndexEntry } from './initialState';

const lakehouseIndexEntry =
  (fileId: string) =>
  (state: FileStore): LakehouseIndexEntry | undefined =>
    state.lakehouseIndex?.[fileId];

const isTerminal = (entry: LakehouseIndexEntry | undefined): boolean =>
  entry?.status === 'done' || entry?.status === 'error';

export const lakehouseIndexSelectors = {
  entry: lakehouseIndexEntry,
  isTerminal: (fileId: string) => (state: FileStore) =>
    isTerminal(lakehouseIndexEntry(fileId)(state)),
};
