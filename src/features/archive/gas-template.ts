export const GOOGLE_APPS_SCRIPT_CODE_GS = `/**
 * HR PMPI — Sinkronisasi Arsip Google Drive melalui Google Apps Script
 * Deploy sebagai Web App:
 * - Execute as: Me
 * - Who has access: Anyone (atau Anyone with the link)
 */

const DEFAULT_ROOT_FOLDER_ID = ''; // Opsional: isi ID Folder Google Drive utama
const SECRET_TOKEN = '';           // Opsional: samakan dengan Token Sinkronisasi di HR PMPI
const MAX_DEPTH = 4;               // Kedalaman maksimal subfolder saat sinkronisasi

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (SECRET_TOKEN && params.token !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'Token sinkronisasi tidak valid.' });
    }

    const folderId = (params.folderId || DEFAULT_ROOT_FOLDER_ID || '').trim();
    const rootFolder = folderId
      ? DriveApp.getFolderById(folderId)
      : DriveApp.getRootFolder();

    const items = [];
    collectFolderContents_(rootFolder, rootFolder.getId(), '', 0, items);

    return jsonResponse({
      ok: true,
      rootFolderId: rootFolder.getId(),
      rootFolderName: rootFolder.getName(),
      syncedAt: new Date().toISOString(),
      items: items,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (SECRET_TOKEN && body.token !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'Token sinkronisasi tidak valid.' });
    }

    const action = body.action || '';
    const parentId = (body.parentId || body.folderId || DEFAULT_ROOT_FOLDER_ID || '').trim();
    const targetParent = parentId
      ? DriveApp.getFolderById(parentId)
      : DriveApp.getRootFolder();

    if (action === 'createFolder') {
      const folderName = String(body.name || '').trim();
      if (!folderName) {
        return jsonResponse({ ok: false, error: 'Nama folder tidak boleh kosong.' });
      }
      const created = targetParent.createFolder(folderName);
      return jsonResponse({
        ok: true,
        item: serializeFolder_(created, targetParent.getId(), ''),
      });
    }

    if (action === 'uploadFile') {
      const fileName = String(body.name || '').trim();
      const mimeType = String(body.mimeType || 'application/octet-stream');
      const base64Data = String(body.base64Data || '');
      if (!fileName || !base64Data) {
        return jsonResponse({ ok: false, error: 'Data berkas tidak lengkap.' });
      }
      const bytes = Utilities.base64Decode(base64Data);
      const blob = Utilities.newBlob(bytes, mimeType, fileName);
      const created = targetParent.createFile(blob);
      return jsonResponse({
        ok: true,
        item: serializeFile_(created, targetParent.getId(), ''),
      });
    }

    if (action === 'editItem') {
      const itemId = String(body.itemId || body.id || '').trim();
      if (!itemId) {
        return jsonResponse({ ok: false, error: 'ID item yang akan diubah wajib diisi.' });
      }
      const isFolder = Boolean(body.isFolder);
      const newName = String(body.name || '').trim();
      const targetParentId = String(body.targetParentId || '').trim();

      const target = resolveDriveTarget_(itemId, isFolder);
      if (newName) {
        target.setName(newName);
      }

      if (targetParentId) {
        if (targetParentId === itemId) {
          return jsonResponse({
            ok: false,
            error: 'Folder tidak dapat dipindahkan ke dalam dirinya sendiri.',
          });
        }
        const destination = DriveApp.getFolderById(targetParentId);
        target.moveTo(destination);
      }

      const effectiveParentId = resolveFirstParentId_(target) || targetParent.getId();
      const item = isDriveFolder_(target, isFolder)
        ? serializeFolder_(target, effectiveParentId, '')
        : serializeFile_(target, effectiveParentId, '');

      return jsonResponse({
        ok: true,
        item: item,
      });
    }

    if (action === 'deleteItem') {
      const itemId = String(body.itemId || body.id || '').trim();
      if (!itemId) {
        return jsonResponse({ ok: false, error: 'ID item yang akan dihapus wajib diisi.' });
      }
      if (
        (DEFAULT_ROOT_FOLDER_ID && itemId === DEFAULT_ROOT_FOLDER_ID) ||
        (body.rootFolderId && itemId === String(body.rootFolderId).trim())
      ) {
        return jsonResponse({
          ok: false,
          error: 'Folder root arsip tidak dapat dihapus.',
        });
      }

      const target = resolveDriveTarget_(itemId, Boolean(body.isFolder));
      target.setTrashed(true);

      return jsonResponse({
        ok: true,
        deletedId: itemId,
      });
    }

    return jsonResponse({ ok: false, error: 'Aksi tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function resolveDriveTarget_(itemId, isFolderHint) {
  if (isFolderHint) {
    return DriveApp.getFolderById(itemId);
  }
  try {
    return DriveApp.getFileById(itemId);
  } catch (_err) {
    return DriveApp.getFolderById(itemId);
  }
}

function isDriveFolder_(target, isFolderHint) {
  if (isFolderHint) return true;
  return typeof target.getFiles === 'function' && typeof target.getMimeType !== 'function';
}

function resolveFirstParentId_(target) {
  try {
    const parents = target.getParents();
    if (parents && parents.hasNext()) {
      return parents.next().getId();
    }
  } catch (_err) {
    // Abaikan jika gagal membaca parent
  }
  return '';
}

function collectFolderContents_(folder, parentId, currentPath, depth, out) {
  if (depth > MAX_DEPTH) return;

  const subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    const sub = subFolders.next();
    if (sub.isTrashed()) continue;
    const subPath = currentPath ? currentPath + '/' + sub.getName() : sub.getName();
    out.push(serializeFolder_(sub, parentId, subPath));
    collectFolderContents_(sub, sub.getId(), subPath, depth + 1, out);
  }

  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;
    const filePath = currentPath ? currentPath + '/' + file.getName() : file.getName();
    out.push(serializeFile_(file, parentId, filePath));
  }
}

function serializeFolder_(folder, parentId, path) {
  return {
    id: folder.getId(),
    name: folder.getName(),
    mimeType: 'application/vnd.google-apps.folder',
    isFolder: true,
    parentId: parentId,
    sizeBytes: null,
    modifiedTime: folder.getLastUpdated().toISOString(),
    webViewLink: folder.getUrl(),
    downloadUrl: null,
    path: path,
  };
}

function serializeFile_(file, parentId, path) {
  const id = file.getId();
  return {
    id: id,
    name: file.getName(),
    mimeType: file.getMimeType(),
    isFolder: false,
    parentId: parentId,
    sizeBytes: file.getSize(),
    modifiedTime: file.getLastUpdated().toISOString(),
    webViewLink: file.getUrl(),
    downloadUrl: 'https://drive.google.com/uc?export=download&id=' + id,
    path: path,
  };
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
`;

export const GOOGLE_APPS_SCRIPT_SETUP_STEPS = [
  {
    step: 1,
    title: 'Buka Google Apps Script',
    description:
      'Kunjungi script.google.com menggunakan akun Google Drive perusahaan lalu buat proyek baru.',
  },
  {
    step: 2,
    title: 'Tempel Kode Code.gs',
    description:
      'Salin seluruh kode di bawah ini ke editor Code.gs. Opsional: isi DEFAULT_ROOT_FOLDER_ID untuk membatasi sinkronisasi ke satu folder arsip.',
  },
  {
    step: 3,
    title: 'Deploy sebagai Web App',
    description:
      'Klik Deploy → New deployment → pilih jenis Web app.',
  },
  {
    step: 4,
    title: 'Atur Akses Eksekusi',
    description:
      'Pilih "Execute as: Me" dan "Who has access: Anyone", lalu klik Deploy dan izinkan akses Google Drive.',
  },
  {
    step: 5,
    title: 'Hubungkan ke HR PMPI',
    description:
      'Simpan URL Web App (/exec) sebagai Secret GOOGLE_APPS_SCRIPT_URL dan ID Folder Drive sebagai GOOGLE_DRIVE_FOLDER_ID, atau tempel langsung di dialog Konfigurasi Arsip.',
  },
] as const;
