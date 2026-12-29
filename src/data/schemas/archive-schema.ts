import { z } from 'zod';

export const archiveItemKindSchema = z.enum([
  'folder',
  'pdf',
  'document',
  'spreadsheet',
  'presentation',
  'image',
  'archive',
  'other',
]);

export type ArchiveItemKind = z.infer<typeof archiveItemKindSchema>;

export const archiveItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  mimeType: z.string().default('application/octet-stream'),
  isFolder: z.boolean(),
  kind: archiveItemKindSchema,
  parentId: z.string().nullable().default(null),
  sizeBytes: z.number().nonnegative().nullable().default(null),
  modifiedTime: z.string().nullable().default(null),
  webViewLink: z.string().nullable().default(null),
  downloadUrl: z.string().nullable().default(null),
  path: z.string().default(''),
});

export type ArchiveItem = z.infer<typeof archiveItemSchema>;

export const archiveConfigSchema = z.object({
  schemaVersion: z.literal(1),
  scriptUrl: z.string(),
  rootFolderId: z.string(),
  syncToken: z.string(),
  autoSyncOnOpen: z.boolean().default(true),
  updatedAt: z.string(),
});

export type ArchiveConfig = z.infer<typeof archiveConfigSchema>;

export const archiveSyncSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  lastSyncedAt: z.string(),
  rootFolderId: z.string().nullable().default(null),
  rootFolderName: z.string().default('Google Drive'),
  items: z.array(archiveItemSchema),
});

export type ArchiveSyncSnapshot = z.infer<typeof archiveSyncSnapshotSchema>;
