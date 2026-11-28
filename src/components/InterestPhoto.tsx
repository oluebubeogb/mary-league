import { interestPicture } from "@/lib/interest-image";

/** Interest picture with object-position set so faces stay in frame, and a srcset when a smaller file exists. */
export function InterestPhoto({ it, className, alt = "", loading, sizes }: {
  it: { slug: string; coverImage: string | null };
  className?: string;
  alt?: string;
  loading?: "lazy" | "eager";
  sizes?: string;
}) {
  const pic = interestPicture(it);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={pic.src}
      srcSet={pic.srcSet}
      sizes={sizes ?? pic.sizes}
      alt={alt}
      loading={loading}
      className={className}
      style={{ objectPosition: pic.position }}
    />
  );
}
