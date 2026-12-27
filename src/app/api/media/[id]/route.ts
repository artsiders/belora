import { readImage } from "@/modules/media/media.service";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const image = await readImage((await params).id);
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      // Une image n'est jamais modifiée : une nouvelle photo reçoit un nouvel identifiant
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
