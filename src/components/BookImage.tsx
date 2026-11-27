import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookImageProps {
  src: string;
  alt: string;
  title?: string;
  author?: string;
  className?: string;
}

export function BookImage({ src, alt, title, author, className = '' }: BookImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`w-full h-full bg-[#ECEAE4] flex flex-col items-center justify-center p-6 text-center border border-[#DDD9D0] ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-8 h-8 text-[#6B6964] mb-3" strokeWidth={1.5} />
        {title && (
          <p className="font-serif text-base font-semibold text-[#141413] leading-snug mb-1">
            {title}
          </p>
        )}
        {author && <p className="text-xs text-[#6B6964]">{author}</p>}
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
    />
  );
}
