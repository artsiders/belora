import Image from "next/image";
import { ShoppingBag } from "lucide-react";
import { mediaUrl } from "@/modules/media/limits";

interface ProductImageProps {
  id: string | null | undefined;
  alt: string;
  sizes: string;
  className?: string;
}

/** Photo d'un produit, ou repère neutre s'il n'en a pas. */
export function ProductImage({ id, alt, sizes, className = "" }: ProductImageProps) {
  return (
    <div className={`relative overflow-hidden bg-neutral-100 flex items-center justify-center ${className}`}>
      {id ? (
        <Image src={mediaUrl(id)} alt={alt} fill sizes={sizes} className="object-cover" />
      ) : (
        <ShoppingBag className="w-1/4 h-1/4 max-w-10 text-neutral-300" aria-hidden />
      )}
    </div>
  );
}
