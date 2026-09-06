import { NextRequest, NextResponse } from "next/server";
import { saveUpload } from "@/lib/storage";
import { ipBasedKeyGenerator, withRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
];

const MAX_FILE_SIZE = 12 * 1024 * 1024; // 12 MB

async function handleKycUpload(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const documentRole = (formData.get("role") as string) || "kyc_document";

    if (!file) {
      return NextResponse.json(
        { success: false, error: "Aucun fichier fourni." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "Le fichier dépasse la limite maximale de 12 Mo." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
      return NextResponse.json(
        {
          success: false,
          error: "Format de fichier non supporté. Veuillez utiliser une image (JPG, PNG, WebP) ou un PDF.",
        },
        { status: 400 }
      );
    }

    // Save using the existing storage service (local /uploads/ or R2)
    const safeRole = documentRole.replace(/[^a-zA-Z0-9_-]/g, "_");
    const uploadResult = await saveUpload(file, undefined, {
      r2Folder: `PropertyPro/kyc/${safeRole}`,
    });

    if (!uploadResult?.url) {
      return NextResponse.json(
        { success: false, error: "Échec du stockage du fichier." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      url: uploadResult.url,
      filename: uploadResult.objectKey?.split("/").pop() || file.name,
      originalName: file.name,
      size: file.size,
      mimeType: file.type,
    });
  } catch (err: any) {
    console.error("[KYC Upload Error]:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Erreur lors du téléversement." },
      { status: 500 }
    );
  }
}

export const POST = withRateLimit(
  {
    windowMs: 15 * 60 * 1000,
    maxRequests: 30,
    keyGenerator: ipBasedKeyGenerator,
  },
  handleKycUpload
);
