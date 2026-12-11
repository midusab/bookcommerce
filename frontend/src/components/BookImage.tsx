import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookImageProps {
  src: string;
  alt: string;
  title?: string;
  author?: string;
  className?: string;
  priority?: boolean;
}

export function BookImage({
  src,
  alt,
  title,
  author,
  className = '',
  priority = false,
}: BookImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`w-full h-full liquid-glass-subtle flex flex-col items-center justify-center p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-8 h-8 text-[#6E6E73] mb-3" strokeWidth={1.5} />
        {title && (
          <p className="font-serif text-base font-semibold text-[#1D1D1F] leading-snug mb-1">
            {title}
          </p>
        )}
        {author && <p className="text-xs text-[#6E6E73]">{author}</p>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
