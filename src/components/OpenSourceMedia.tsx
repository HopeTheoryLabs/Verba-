import { memo, useState, type ReactNode } from 'react';
import { Globe2 } from 'lucide-react';
import { getLanguageFlagPath } from '../data/languageFlags';
import type { OpenSourcePhotoAsset } from '../data/openSourceAssets';

const FLAG_SIZE_SPECS = {
  xs: { className: 'w-4 h-3 rounded-[2px]', width: 16, height: 12 },
  sm: { className: 'w-5 h-[15px] rounded-[3px]', width: 20, height: 15 },
  md: { className: 'w-6 h-[18px] rounded-[3px]', width: 24, height: 18 },
  lg: { className: 'w-7 h-[21px] rounded-[4px]', width: 28, height: 21 },
} as const;

export const LanguageFlag = memo(function LanguageFlag({
  code,
  size = 'sm',
  className = '',
}: {
  code: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = getLanguageFlagPath(code);
  const spec = FLAG_SIZE_SPECS[size];

  if (failed) {
    return (
      <span
        aria-hidden="true"
        className={`${spec.className} inline-flex items-center justify-center bg-[#E5E2DB] dark:bg-[#242421] text-[9px] font-mono font-semibold uppercase text-[#595751] dark:text-[#A3A19A] shrink-0 ${className}`}
      >
        {code.slice(0, 2)}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      width={spec.width}
      height={spec.height}
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${spec.className} object-cover shrink-0 ring-1 ring-black/10 dark:ring-white/15 select-none ${className}`}
    />
  );
});

export const OpenSourcePhotoFrame = memo(function OpenSourcePhotoFrame({
  photo,
  className = '',
  imgClassName = '',
  scrim = true,
  children,
}: {
  photo: OpenSourcePhotoAsset;
  className?: string;
  imgClassName?: string;
  scrim?: boolean;
  children?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={`relative overflow-hidden bg-[#141413] text-[#F3F2EE] ${className}`}>
      {!failed ? (
        <img
          src={photo.localPath}
          alt={photo.alt}
          width={800}
          height={450}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover transition-transform duration-500 ease-out ${imgClassName}`}
        />
      ) : (
        <div
          aria-hidden="true"
          className="w-full h-full bg-[#191917] flex items-center justify-center"
        >
          <Globe2 className="w-7 h-7 text-[#595751]" />
        </div>
      )}

      {scrim && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0B0A]/85 via-[#0B0B0A]/30 to-transparent"
        />
      )}

      {children}
    </div>
  );
});
