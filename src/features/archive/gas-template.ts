export const GOOGLE_APPS_SCRIPT_CODE_GS = `/**
 * HR PMPI — Sinkronisasi & Pengelolaan Arsip Google Drive melalui Google Apps Script
 *
 * Cara Deploy sebagai Web App:
 * 1. Buka https://script.google.com menggunakan akun Google Drive pemilik folder arsip.
 * 2. Buat proyek baru lalu tempel seluruh kode ini ke file Code.gs, kemudian tekan Ctrl+S untuk menyimpan.
 * 3. Klik Terapkan (Deploy) -> Deployment baru (New deployment) -> pilih jenis "Aplikasi web" (Web app).
 * 4. Atur konfigurasi:
 *    - Jalankan sebagai (Execute as): Saya (Me)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 5. Klik Terapkan (Deploy), izinkan akses Google Drive, lalu salin URL Web App (.../exec).
 * 6. Simpan URL tersebut ke Secret server \`GOOGLE_APPS_SCRIPT_URL\`
 *    dan ID folder Google Drive ke Secret server \`GOOGLE_DRIVE_FOLDER_ID\`.
 */

const DEFAULT_ROOT_FOLDER_ID = '';        // Opsional: fallback ID/URL folder Drive utama jika GOOGLE_DRIVE_FOLDER_ID kosong
const SECRET_TOKEN = '';                  // Opsional: samakan dengan Secret server GOOGLE_APPS_SCRIPT_TOKEN
const MAX_DEPTH = 6;                      // Kedalaman maksimal subfolder saat sinkronisasi
const MAX_ITEMS = 2500;                   // Batas aman jumlah item agar tidak timeout pada folder sangat besar
const LOCK_TIMEOUT_MS = 15000;            // Batas tunggu kunci antrean saat tulis/ubah bersamaan (15 detik)
const AUTO_SHARE_ANYONE_WITH_LINK = false; // Ubah ke true jika file/folder baru otomatis dibagikan "Anyone with link (View)"

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (!verifyToken_(params.token)) {
      return jsonResponse({ ok: false, error: 'Token sinkronisasi tidak valid.' });
    }

    const action = String(params.action || 'list').trim();
    const rootFolder = resolveTargetFolder_(params.folderId || DEFAULT_ROOT_FOLDER_ID, 'Folder arsip utama');

    if (action === 'ping' || action === 'health') {
      return jsonResponse({
        ok: true,
        status: 'ready',
        rootFolderId: rootFolder.getId(),
        rootFolderName: rootFolder.getName(),
        syncedAt: new Date().toISOString(),
      });
    }

    const items = [];
    const visitedFolderIds = {};
    visitedFolderIds[rootFolder.getId()] = true;
    const state = { truncated: false };

    collectFolderContents_(rootFolder, rootFolder.getId(), '', 0, items, visitedFolderIds, state);

    return jsonResponse({
      ok: true,
      rootFolderId: rootFolder.getId(),
      rootFolderName: rootFolder.getName(),
      syncedAt: new Date().toISOString(),
      itemCount: items.length,
      truncated: state.truncated,
      items: items,
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: formatGasError_(err),
    });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  let lockAcquired = false;

  try {
    const body = parsePostBody_(e);
    const params = (e && e.parameter) || {};
    if (!verifyToken_(body.token || params.token)) {
      return jsonResponse({ ok: false, error: 'Token sinkronisasi tidak valid.' });
    }

    const action = String(body.action || params.action || '').trim();
    if (!action) {
      return jsonResponse({ ok: false, error: 'Parameter action wajib diisi.' });
    }

    lockAcquired = lock.tryLock(LOCK_TIMEOUT_MS);
    if (!lockAcquired) {
      return jsonResponse({
        ok: false,
        error: 'Server arsip sedang sibuk memproses permintaan lain. Silakan coba beberapa detik lagi.',
      });
    }

    const fallbackParentInput = body.parentId || body.folderId || DEFAULT_ROOT_FOLDER_ID;
    const rootGuardId = extractDriveId_(body.rootFolderId || DEFAULT_ROOT_FOLDER_ID);

    switch (action) {
      case 'createFolder':
        return handleCreateFolder_(body, fallbackParentInput);
      case 'uploadFile':
        return handleUploadFile_(body, fallbackParentInput);
      case 'editItem':
        return handleEditItem_(body, fallbackParentInput, rootGuardId);
      case 'deleteItem':
        return handleDeleteItem_(body, rootGuardId);
      default:
        return jsonResponse({ ok: false, error: 'Aksi tidak dikenali: ' + action });
    }
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: formatGasError_(err),
    });
  } finally {
    if (lockAcquired) {
      try {
        lock.releaseLock();
      } catch (_releaseErr) {
        // Abaikan error pelepasan lock
      }
    }
  }
}

function handleCreateFolder_(body, fallbackParentInput) {
  const folderName = sanitizeDriveItemName_(body.name);
  if (!folderName) {
    return jsonResponse({ ok: false, error: 'Nama folder tidak boleh kosong.' });
  }

  const targetParent = resolveTargetFolder_(fallbackParentInput, 'Folder tujuan');
  const created = targetParent.createFolder(folderName);
  applyOptionalPublicSharing_(created);

  return jsonResponse({
    ok: true,
    item: serializeFolder_(created, targetParent.getId(), ''),
  });
}

function handleUploadFile_(body, fallbackParentInput) {
  const fileName = sanitizeDriveItemName_(body.name);
  const mimeType = String(body.mimeType || 'application/octet-stream').trim() || 'application/octet-stream';
  let base64Data = String(body.base64Data || '').trim();

  if (!fileName || !base64Data) {
    return jsonResponse({ ok: false, error: 'Nama berkas dan isi berkas wajib lengkap.' });
  }

  const commaIdx = base64Data.indexOf(',');
  if (base64Data.indexOf('data:') === 0 && commaIdx >= 0) {
    base64Data = base64Data.slice(commaIdx + 1).trim();
  }

  const bytes = Utilities.base64Decode(base64Data);
  const blob = Utilities.newBlob(bytes, mimeType, fileName);
  const targetParent = resolveTargetFolder_(fallbackParentInput, 'Folder tujuan unggah');
  const created = targetParent.createFile(blob);
  applyOptionalPublicSharing_(created);

  return jsonResponse({
    ok: true,
    item: serializeFile_(created, targetParent.getId(), ''),
  });
}

function handleEditItem_(body, fallbackParentInput, rootGuardId) {
  const itemId = extractDriveId_(body.itemId || body.id);
  if (!itemId) {
    return jsonResponse({ ok: false, error: 'ID item yang akan diubah wajib diisi.' });
  }

  const isFolderHint = Boolean(body.isFolder);
  const hasNewName = typeof body.name === 'string' && body.name.trim().length > 0;
  const newName = hasNewName ? sanitizeDriveItemName_(body.name) : '';
  const targetParentId = extractDriveId_(body.targetParentId);

  if (hasNewName && !newName) {
    return jsonResponse({ ok: false, error: 'Nama baru item tidak valid.' });
  }

  const target = resolveDriveTarget_(itemId, isFolderHint);
  const targetIsFolder = isDriveFolder_(target, isFolderHint);

  if (target.isTrashed && target.isTrashed()) {
    return jsonResponse({
      ok: false,
      error: 'Item sudah berada di Trash Google Drive dan tidak dapat diubah.',
    });
  }

  if (targetParentId) {
    if (rootGuardId && itemId === rootGuardId) {
      return jsonResponse({
        ok: false,
        error: 'Folder root arsip tidak dapat dipindahkan.',
      });
    }
    if (targetParentId === itemId) {
      return jsonResponse({
        ok: false,
        error: 'Folder tidak dapat dipindahkan ke dalam dirinya sendiri.',
      });
    }
    if (targetIsFolder && isDescendantFolder_(itemId, targetParentId)) {
      return jsonResponse({
        ok: false,
        error: 'Folder tidak dapat dipindahkan ke dalam subfolder miliknya sendiri.',
      });
    }
    const destination = resolveTargetFolder_(targetParentId, 'Folder tujuan pemindahan');
    target.moveTo(destination);
  }

  if (newName) {
    target.setName(newName);
  }

  const fallbackParent = resolveTargetFolder_(fallbackParentInput, 'Folder arsip');
  const effectiveParentId = resolveFirstParentId_(target) || fallbackParent.getId();
  const item = targetIsFolder
    ? serializeFolder_(target, effectiveParentId, '')
    : serializeFile_(target, effectiveParentId, '');

  return jsonResponse({
    ok: true,
    item: item,
  });
}

function handleDeleteItem_(body, rootGuardId) {
  const itemId = extractDriveId_(body.itemId || body.id);
  if (!itemId) {
    return jsonResponse({ ok: false, error: 'ID item yang akan dihapus wajib diisi.' });
  }

  const defaultRootId = extractDriveId_(DEFAULT_ROOT_FOLDER_ID);
  if ((defaultRootId && itemId === defaultRootId) || (rootGuardId && itemId === rootGuardId)) {
    return jsonResponse({
      ok: false,
      error: 'Folder root arsip tidak dapat dihapus.',
    });
  }

  const target = resolveDriveTarget_(itemId, Boolean(body.isFolder));
  if (!target.isTrashed || !target.isTrashed()) {
    target.setTrashed(true);
  }

  return jsonResponse({
    ok: true,
    deletedId: itemId,
  });
}

function verifyToken_(incomingToken) {
  const expected = String(SECRET_TOKEN || '').trim();
  if (!expected) return true;
  return String(incomingToken || '').trim() === expected;
}

function parsePostBody_(e) {
  if (e && e.postData && typeof e.postData.contents === 'string') {
    const raw = e.postData.contents.trim();
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_jsonErr) {
      throw new Error('Payload permintaan POST bukan format JSON yang valid.');
    }
  }
  if (e && e.parameter && typeof e.parameter.payload === 'string') {
    try {
      const parsedParam = JSON.parse(e.parameter.payload);
      return parsedParam && typeof parsedParam === 'object' ? parsedParam : {};
    } catch (_paramErr) {
      throw new Error('Parameter payload bukan format JSON yang valid.');
    }
  }
  return {};
}

function extractDriveId_(rawValue) {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed) return '';

  const folderMatch = trimmed.match(/\\/folders\\/([a-zA-Z0-9_-]+)/i);
  if (folderMatch && folderMatch[1]) {
    return folderMatch[1];
  }

  const fileMatch = trimmed.match(/\\/d\\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch && fileMatch[1]) {
    return fileMatch[1];
  }

  const idQueryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
  if (idQueryMatch && idQueryMatch[1]) {
    return idQueryMatch[1];
  }

  return trimmed;
}

function sanitizeDriveItemName_(rawName) {
  return String(rawName || '')
    .replace(/[\\u0000-\\u001F\\u007F]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
}

function resolveTargetFolder_(folderInput, label) {
  const folderId = extractDriveId_(folderInput);
  const folder = folderId
    ? DriveApp.getFolderById(folderId)
    : DriveApp.getRootFolder();

  if (folder.isTrashed()) {
    throw new Error((label || 'Folder') + ' sedang berada di Trash Google Drive.');
  }
  return folder;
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

function isDescendantFolder_(ancestorId, candidateFolderId) {
  let cursorId = candidateFolderId;
  const visited = {};
  let hops = 0;

  while (cursorId && hops < 30) {
    if (cursorId === ancestorId) return true;
    if (visited[cursorId]) break;
    visited[cursorId] = true;
    hops += 1;

    try {
      const folder = DriveApp.getFolderById(cursorId);
      cursorId = resolveFirstParentId_(folder);
    } catch (_err) {
      break;
    }
  }
  return false;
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

function applyOptionalPublicSharing_(driveItem) {
  if (!AUTO_SHARE_ANYONE_WITH_LINK) return;
  try {
    driveItem.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (_shareErr) {
    // Abaikan jika kebijakan Workspace membatasi sharing publik
  }
}

function collectFolderContents_(folder, parentId, currentPath, depth, out, visitedFolderIds, state) {
  if (depth >= MAX_DEPTH || out.length >= MAX_ITEMS) {
    if (out.length >= MAX_ITEMS) state.truncated = true;
    return;
  }

  const subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    if (out.length >= MAX_ITEMS) {
      state.truncated = true;
      return;
    }
    const sub = subFolders.next();
    if (sub.isTrashed()) continue;
    const subId = sub.getId();
    const subPath = currentPath ? currentPath + '/' + sub.getName() : sub.getName();
    out.push(serializeFolder_(sub, parentId, subPath));

    if (!visitedFolderIds[subId]) {
      visitedFolderIds[subId] = true;
      collectFolderContents_(sub, subId, subPath, depth + 1, out, visitedFolderIds, state);
    }
  }

  const files = folder.getFiles();
  while (files.hasNext()) {
    if (out.length >= MAX_ITEMS) {
      state.truncated = true;
      return;
    }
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

function formatGasError_(err) {
  const raw = err && err.message ? String(err.message) : String(err || 'Terjadi kesalahan pada Google Apps Script.');
  const lower = raw.toLowerCase();

  if (lower.indexOf('no item with the given id') >= 0 || lower.indexOf('not found') >= 0) {
    return 'Folder atau berkas Google Drive dengan ID tersebut tidak ditemukan atau sudah dihapus.';
  }
  if (lower.indexOf('you do not have permission') >= 0 || lower.indexOf('access denied') >= 0) {
    return 'Akun Google pemilik Apps Script tidak memiliki izin untuk mengakses atau mengubah folder/berkas Drive tersebut.';
  }
  if (lower.indexOf('invoked too many times') >= 0 || lower.indexOf('rate limit') >= 0) {
    return 'Batas kuota permintaan Google Apps Script tercapai sementara. Coba lagi beberapa saat lagi.';
  }
  if (lower.indexOf('cannot move') >= 0) {
    return 'Pemindahan item tidak diizinkan oleh struktur folder Google Drive.';
  }
  return raw;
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
    title: 'Tempel & Simpan Code.gs',
    description:
      'Salin seluruh kode di bawah ini ke editor Code.gs lalu tekan Ctrl+S untuk menyimpan perubahan.',
  },
  {
    step: 3,
    title: 'Deploy sebagai Web App',
    description:
      'Klik Terapkan (Deploy) → Deployment baru → pilih jenis Aplikasi web (Web app).',
  },
  {
    step: 4,
    title: 'Atur Akses Eksekusi',
    description:
      'Pilih "Jalankan sebagai: Saya" (Execute as: Me) dan "Yang memiliki akses: Siapa saja" (Who has access: Anyone), lalu izinkan akses Google Drive.',
  },
  {
    step: 5,
    title: 'Hubungkan ke HR PMPI',
    description:
      'Simpan URL Web App (/exec) sebagai Secret GOOGLE_APPS_SCRIPT_URL dan ID Folder Drive sebagai GOOGLE_DRIVE_FOLDER_ID.',
  },
] as const;
