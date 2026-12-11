import { clearDriveAccessToken } from './firebase';

export const KUMO_DRIVE_FOLDER_NAME = 'Kumo Atelier - Ảnh mẫu Cosplay';
export const GDRIVE_URI_PREFIX = 'gdrive://';

const MAX_DRIVE_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB

interface DriveFolderInfo {
  id: string;
  name: string;
  webViewLink: string;
}

export interface DriveUploadedImage {
  fileId: string;
  fileName: string;
  webViewLink: string;
  folderId: string;
  folderWebViewLink: string;
  uri: string;
}

// Strict in-memory caches (cleared on sign-out)
const folderCacheByUid = new Map<string, DriveFolderInfo>();
const blobUrlCacheByFileId = new Map<string, string>();
const inFlightImageFetches = new Map<string, Promise<string>>();

export function extractDriveFileId(src?: string | null, explicitFileId?: string | null): string | null {
  if (explicitFileId && /^[a-zA-Z0-9_-]+$/.test(explicitFileId)) {
    return explicitFileId;
  }
  if (!src) return null;
  if (src.startsWith(GDRIVE_URI_PREFIX)) {
    const id = src.slice(GDRIVE_URI_PREFIX.length).trim();
    return /^[a-zA-Z0-9_-]+$/.test(id) ? id : null;
  }
  return null;
}

export function getDriveWebViewUrl(fileId: string, existingLink?: string): string {
  if (existingLink && existingLink.startsWith('https://')) {
    return existingLink;
  }
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
}

export function getCachedDriveFolder(uid: string): DriveFolderInfo | null {
  return folderCacheByUid.get(uid) || null;
}

export function clearDriveLocalCaches() {
  folderCacheByUid.clear();
  inFlightImageFetches.clear();
  blobUrlCacheByFileId.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke errors
    }
  });
  blobUrlCacheByFileId.clear();
}

async function parseDriveError(res: Response): Promise<string> {
  if (res.status === 401) {
    clearDriveAccessToken();
    return 'Phiên kết nối Google Drive đã hết hạn. Vui lòng kết nối lại Google Drive.';
  }
  if (res.status === 403) {
    return 'Chưa có quyền truy cập tệp này trên Google Drive (có thể ảnh thuộc Drive của thành viên khác hoặc quyền chưa được cấp).';
  }
  if (res.status === 404) {
    return 'Không tìm thấy ảnh trên Google Drive (tệp có thể đã bị xóa trên Drive).';
  }
  try {
    const data = (await res.json()) as { error?: { message?: string } };
    if (data?.error?.message) {
      return `Lỗi Google Drive: ${data.error.message}`;
    }
  } catch {
    // Fallback
  }
  return `Không thể kết nối Google Drive (mã ${res.status}).`;
}

export async function ensureKumoDriveFolder(
  accessToken: string,
  uid: string
): Promise<DriveFolderInfo> {
  const cached = folderCacheByUid.get(uid);
  if (cached) return cached;

  const escapedName = KUMO_DRIVE_FOLDER_NAME.replace(/'/g, "\\'");
  const query = `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    query
  )}&fields=files(id,name,webViewLink)&spaces=drive&pageSize=1`;

  const searchRes = await fetch(listUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!searchRes.ok) {
    throw new Error(await parseDriveError(searchRes));
  }

  const searchData = (await searchRes.json()) as {
    files?: { id: string; name: string; webViewLink?: string }[];
  };

  if (searchData.files && searchData.files.length > 0) {
    const existing = searchData.files[0];
    const info: DriveFolderInfo = {
      id: existing.id,
      name: existing.name,
      webViewLink:
        existing.webViewLink ||
        `https://drive.google.com/drive/folders/${encodeURIComponent(existing.id)}`,
    };
    folderCacheByUid.set(uid, info);
    return info;
  }

  // Create dedicated folder in the signed-in user's personal Drive
  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: KUMO_DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );

  if (!createRes.ok) {
    throw new Error(await parseDriveError(createRes));
  }

  const created = (await createRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };

  const info: DriveFolderInfo = {
    id: created.id,
    name: created.name,
    webViewLink:
      created.webViewLink ||
      `https://drive.google.com/drive/folders/${encodeURIComponent(created.id)}`,
  };
  folderCacheByUid.set(uid, info);
  return info;
}

function buildCleanDriveFileName(file: File, label?: string): string {
  const extMatch = file.name.match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : file.type === 'image/png' ? 'png' : 'jpg';
  const baseRaw = (label || file.name.replace(/\.[^.]+$/, '') || 'cosplay-ref')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
  const stamp = new Date().toISOString().slice(0, 10);
  return `${baseRaw || 'kumo-ref'} (${stamp}).${ext}`;
}

export async function uploadImageToGoogleDrive(
  file: File,
  options: {
    accessToken: string;
    uid: string;
    label?: string;
  }
): Promise<DriveUploadedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP, HEIC...).');
  }
  if (file.size > MAX_DRIVE_IMAGE_BYTES) {
    throw new Error('Ảnh vượt quá 15 MB. Vui lòng chọn ảnh nhỏ hơn.');
  }

  const folder = await ensureKumoDriveFolder(options.accessToken, options.uid);
  const cleanName = buildCleanDriveFileName(file, options.label);

  const metadata = {
    name: cleanName,
    parents: [folder.id],
    description: 'Ảnh mẫu cosplay lưu từ Kumo Atelier',
  };

  const boundary = `kumo_drive_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${file.type || 'image/jpeg'}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const bodyBlob = new Blob([metadataPart, file, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBlob,
    }
  );

  if (!uploadRes.ok) {
    throw new Error(await parseDriveError(uploadRes));
  }

  const uploaded = (await uploadRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };

  // Prime in-memory object URL cache immediately so the UI renders without a second fetch
  try {
    const localObjectUrl = URL.createObjectURL(file);
    blobUrlCacheByFileId.set(uploaded.id, localObjectUrl);
  } catch {
    // Non-fatal
  }

  return {
    fileId: uploaded.id,
    fileName: uploaded.name || cleanName,
    webViewLink: getDriveWebViewUrl(uploaded.id, uploaded.webViewLink),
    folderId: folder.id,
    folderWebViewLink: folder.webViewLink,
    uri: `${GDRIVE_URI_PREFIX}${uploaded.id}`,
  };
}

export async function fetchDriveImageObjectUrl(
  fileId: string,
  accessToken: string
): Promise<string> {
  const cached = blobUrlCacheByFileId.get(fileId);
  if (cached) return cached;

  const existingPromise = inFlightImageFetches.get(fileId);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      if (!res.ok) {
        throw new Error(await parseDriveError(res));
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      blobUrlCacheByFileId.set(fileId, objectUrl);
      return objectUrl;
    } finally {
      inFlightImageFetches.delete(fileId);
    }
  })();

  inFlightImageFetches.set(fileId, task);
  return task;
}

export async function deleteDriveFile(fileId: string, accessToken: string): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  // 204 No Content or 404 (already removed manually on Drive) both count as cleanly removed
  if (!res.ok && res.status !== 404) {
    throw new Error(await parseDriveError(res));
  }

  const cachedUrl = blobUrlCacheByFileId.get(fileId);
  if (cachedUrl) {
    try {
      URL.revokeObjectURL(cachedUrl);
    } catch {
      // Ignore
    }
    blobUrlCacheByFileId.delete(fileId);
  }
}
