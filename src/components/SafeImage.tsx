import React, { useEffect, useState } from 'react';
import { HardDrive, Image as ImageIcon, Loader2 } from 'lucide-react';
import {
  extractLocalImageId,
  getLocalImageObjectUrl,
  subscribeLocalVault,
} from '../lib/localImageVault';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  compact?: boolean;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
  compact = false,
}) => {
  const localId = extractLocalImageId(src);
  const isLegacyDrive = Boolean(src && src.startsWith('gdrive://'));

  const [vaultTick, setVaultTick] = useState(0);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [localLoading, setLocalLoading] = useState(Boolean(localId));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  useEffect(() => {
    if (!localId) return;
    return subscribeLocalVault(() => {
      setVaultTick((t) => t + 1);
    });
  }, [localId]);

  useEffect(() => {
    if (!localId) {
      setLocalUrl(null);
      setLocalLoading(false);
      return;
    }

    let cancelled = false;
    setLocalLoading(true);
    getLocalImageObjectUrl(localId)
      .then((url) => {
        if (!cancelled) {
          setLocalUrl(url);
          setLocalLoading(false);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLocalUrl(null);
          setLocalLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [localId, vaultTick]);

  if (localId) {
    if (localLoading) {
      return (
        <div
          className={`flex flex-col items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-400 dark:text-zinc-500 select-none ${className}`}
          role="img"
          aria-label={alt}
        >
          <Loader2 className="w-4 h-4 animate-spin opacity-70" />
        </div>
      );
    }

    if (!localUrl || failed) {
      return (
        <div
          title="Ảnh lưu trên thiết bị khác — mọi thông tin đơn vẫn đồng bộ đầy đủ"
          className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200/80 dark:from-zinc-800 dark:to-zinc-900 text-zinc-500 dark:text-zinc-400 select-none ${
            compact ? 'p-1' : 'p-2'
          } ${className}`}
          role="img"
          aria-label={alt}
        >
          <HardDrive className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} opacity-65 shrink-0`} />
          {!compact && (
            <span className="mt-1.5 px-2 text-center text-[11px] font-medium text-zinc-600 dark:text-zinc-400 line-clamp-2">
              Ảnh lưu trên thiết bị khác
            </span>
          )}
        </div>
      );
    }

    return (
      <img
        src={localUrl}
        alt={alt}
        onError={() => setFailed(true)}
        className={className}
        loading="lazy"
      />
    );
  }

  if (!src || isLegacyDrive || failed) {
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
