import Image from 'next/image';

export default function ProductImagePlaceholder() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5 px-2 py-2 text-center sm:gap-2 sm:px-3 sm:py-3">
      <Image src="/oveja-pintora.webp" alt="" width={480} height={480} unoptimized
        className="min-h-0 w-[76%] max-w-[30rem] max-h-[30rem] flex-1 object-contain" />
      <p className="text-balance text-xs font-semibold leading-tight shop-muted sm:text-sm">
        Estamos creando esta imagen
      </p>
    </div>
  );
}
