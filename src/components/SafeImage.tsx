import React, { useEffect, useState } from 'react';
import { HardDrive, Image as ImageIcon, Loader2 } from 'lucide-react';
import { getDriveAccessToken, subscribeDriveConnection } from '../lib/firebase';
import { extractDriveFileId, fetchDriveImageObjectUrl } from '../lib/googleDriveService';

interface SafeImageProps {
  src?: string;
  driveFileId?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  driveFileId,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const resolvedDriveId = extractDriveFileId(src, driveFileId);
  const [driveConnectedTick, setDriveConnectedTick] = useState(0);
  const [driveUrl, setDriveUrl] = useState<string | null>(null);
  const [driveState, setDriveState] = useState<'idle' | 'loading' | 'needs_auth' | 'error'>('idle');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src, driveFileId]);

  useEffect(() => {
    if (!resolvedDriveId) return;
    return subscribeDriveConnection(() => {
      setDriveConnectedTick((n) => n + 1);
    });
  }, [resolvedDriveId]);

  useEffect(() => {
    if (!resolvedDriveId) {
      setDriveUrl(null);
      setDriveState('idle');
      return;
    }

    const token = getDriveAccessToken();
    if (!token) {
      setDriveUrl(null);
      setDriveState('needs_auth');
      return;
    }

    let cancelled = false;
    setDriveState('loading');
    fetchDriveImageObjectUrl(resolvedDriveId, token)
      .then((objectUrl) => {
        if (!cancelled) {
          setDriveUrl(objectUrl);
          setDriveState('idle');
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDriveUrl(null);
          setDriveState(getDriveAccessToken() ? 'error' : 'needs_auth');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedDriveId, driveConnectedTick]);

  if (resolvedDriveId) {
    if (driveState === 'loading') {
      return (
        <div
          className={`flex flex-col items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 select-none ${className}`}
          role="img"
          aria-label={alt}
        >
          <Loader2 className="w-5 h-5 animate-spin opacity-70" />
          <span className="mt-1.5 px-2 text-center text-[11px] font-medium">
            Đang tải từ Drive...
          </span>
        </div>
      );
    }

    if (driveState === 'needs_auth') {
      return (
        <div
          className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200/80 dark:from-zinc-800 dark:to-zinc-900 text-zinc-500 dark:text-zinc-400 select-none p-2 ${className}`}
          role="img"
          aria-label={alt}
        >
          <HardDrive className="w-5 h-5 text-indigo-600 dark:text-indigo-400 opacity-85 shrink-0" />
          <span className="mt-1.5 px-2 text-center text-[11px] font-medium text-zinc-700 dark:text-zinc-300 line-clamp-2">
            Kết nối Google Drive để xem ảnh
          </span>
        </div>
      );
    }

    if (driveState === 'error' || !driveUrl || failed) {
      return (
        <div
          className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-zinc-800 dark:to-zinc-900 text-zinc-400 dark:text-zinc-500 select-none p-2 ${className}`}
          role="img"
          aria-label={alt}
        >
          <HardDrive className="w-5 h-5 opacity-60 shrink-0" />
          <span className="mt-1.5 px-2 text-center text-[11px] font-medium text-zinc-500 dark:text-zinc-400 line-clamp-2">
            {fallbackLabel || 'Ảnh trên Google Drive cá nhân'}
          </span>
        </div>
      );
    }

    return (
      <img
        src={driveUrl}
        alt={alt}
        onError={() => setFailed(true)}
        className={className}
        loading="lazy"
      />
    );
  }

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-zinc-800 dark:to-zinc-900 text-zinc-400 dark:text-zinc-500 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageIcon className="w-6 h-6 opacity-60" />
        {fallbackLabel && (
          <span className="mt-1.5 px-3 text-center text-xs font-medium text-zinc-500 dark:text-zinc-400 line-clamp-1">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
};
