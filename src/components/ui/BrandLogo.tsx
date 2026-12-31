import { useState } from 'react';
import { Anchor } from 'lucide-react';

interface BrandLogoProps {
  compact?: boolean;
  darkBg?: boolean;
}

export function BrandLogo({ compact = false, darkBg = true }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg overflow-hidden ${
          darkBg ? 'bg-white/95 p-0.5' : 'bg-ocean-900 p-0.5'
        }`}
      >
        {!imgFailed ? (
          <img
            src="/logo.png"
            alt="Legendary One Logo"
            className="h-full w-full object-contain"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <Anchor className={`h-5 w-5 ${darkBg ? 'text-ocean-900' : 'text-white'}`} />
        )}
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={`truncate text-sm font-bold tracking-tight ${
              darkBg ? 'text-white' : 'text-ocean-950 dark:text-white'
            }`}
          >
            LEO SeafoodPro
          </div>
          <div
            className={`truncate text-[10px] font-medium ${
              darkBg ? 'text-tealbrand-300' : 'text-tealbrand-700 dark:text-tealbrand-300'
            }`}
          >
            Legendary One
          </div>
        </div>
      )}
    </div>
  );
}
