import { type ImageFileState } from './slices/chat';
import { initialImageFileState } from './slices/chat';
import { type FileChunkState } from './slices/chunk';
import { initialFileChunkState } from './slices/chunk';
import { type DocumentState } from './slices/document';
import { initialDocumentState } from './slices/document';
import { type FileManagerState } from './slices/fileManager';
import { initialFileManagerState } from './slices/fileManager';
// [clikhub] additive slice for lakehouse RAG-index status chips.
import { initialLakehouseIndexState, type LakehouseIndexState } from './slices/lakehouseIndex';
import { type ResourceState } from './slices/resource/initialState';
import { initialResourceState } from './slices/resource/initialState';

export type FilesStoreState = ImageFileState &
  DocumentState &
  FileManagerState &
  FileChunkState &
  LakehouseIndexState &
  ResourceState;

export const initialState: FilesStoreState = {
  ...initialImageFileState,
  ...initialDocumentState,
  ...initialFileManagerState,
  ...initialFileChunkState,
  ...initialLakehouseIndexState,
  ...initialResourceState,
};
