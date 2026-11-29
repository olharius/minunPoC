/** A crisp, upscaled pixel-art picture (320×180 source). */
export function PixelArt({ src, className, alt = '' }: { src: string | null; className?: string; alt?: string }) {
  if (!src) return null
  return <img src={src} alt={alt} width={320} height={180} loading="lazy" decoding="async" className={`pixel-art${className ? ` ${className}` : ''}`} />
}
