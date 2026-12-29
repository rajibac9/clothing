import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Eye,
  ImagePlus,
  Link2,
  Loader2,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useRef, useState, type DragEvent } from "react";

import { productsApi } from "@/api/services/products";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import type { ImageRole, ProductImage } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { resolveMediaUrl } from "@/utils/format";

const ACCEPTED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/** Cutouts have no background; the website hangs or stands them in the room. */
const ROLES: { value: ImageRole; label: string }[] = [
  { value: "photo", label: "Photo" },
  { value: "front", label: "Cutout, front" },
  { value: "back", label: "Cutout, back" },
  { value: "detail", label: "Close-up" },
  { value: "shadow", label: "Shadow" },
];

interface ProductImagesManagerProps {
  productId: string;
  productName: string;
  images: ProductImage[];
}

export function ProductImagesManager({ productId, productName, images }: ProductImagesManagerProps) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const canManage = can(PERMISSIONS.productMedia.manage);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadMode, setUploadMode] = useState<"file" | "url">("file");
  const [altText, setAltText] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [uploadingCount, setUploadingCount] = useState(0);
  const [previewImage, setPreviewImage] = useState<ProductImage | null>(null);
  const [deletingImage, setDeletingImage] = useState<ProductImage | null>(null);

  const invalidateProduct = () => {
    void queryClient.invalidateQueries({ queryKey: ["products", productId] });
    void queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const uploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const validFiles: File[] = [];
    for (const file of files) {
      if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
        push({
          variant: "error",
          title: `Unsupported file: ${file.name}`,
          description: "Please upload JPEG, PNG, WEBP, or GIF images.",
        });
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        push({
          variant: "error",
          title: `File too large: ${file.name}`,
          description: "Maximum allowed image size is 5 MB.",
        });
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    setUploadingCount(validFiles.length);
    let uploaded = 0;
    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i]!;
        await productsApi.uploadImage(productId, file, {
          alt_text: altText.trim() || productName,
          sort_order: images.length + i,
        });
        uploaded++;
      }
      setAltText("");
      invalidateProduct();
      push({
        variant: "success",
        title: uploaded === 1 ? "Product image uploaded" : `${uploaded} product images uploaded`,
      });
    } catch (err) {
      push({
        variant: "error",
        title: "Couldn't upload image",
        description: friendlyErrorMessage(err),
      });
      if (uploaded > 0) invalidateProduct();
    } finally {
      setUploadingCount(0);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const addUrlMutation = useMutation({
    mutationFn: () =>
      productsApi.addImageUrl(productId, {
        image_url: externalUrl.trim(),
        alt_text: altText.trim() || productName,
        sort_order: images.length,
      }),
    onSuccess: () => {
      setExternalUrl("");
      setAltText("");
      invalidateProduct();
      push({ variant: "success", title: "Image URL added" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't add image URL", description: friendlyErrorMessage(err) }),
  });

  const setPrimaryMutation = useMutation({
    mutationFn: (imageId: number) => productsApi.setPrimaryImage(productId, imageId),
    onSuccess: () => {
      invalidateProduct();
      push({ variant: "success", title: "Primary image updated" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't set primary image", description: friendlyErrorMessage(err) }),
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: number; role: ImageRole }) => productsApi.updateImage(productId, id, { role }),
    onSuccess: invalidateProduct,
    onError: (err) =>
      push({ variant: "error", title: "Couldn't change what this photo is for", description: friendlyErrorMessage(err) }),
  });

  const removeMutation = useMutation({
    mutationFn: (imageId: number) => productsApi.removeImage(productId, imageId),
    onSuccess: () => {
      setDeletingImage(null);
      invalidateProduct();
      push({ variant: "success", title: "Image removed" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't remove image", description: friendlyErrorMessage(err) }),
  });

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!canManage || uploadingCount > 0) return;
    if (e.dataTransfer.files?.length) {
      void uploadFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <Card>
          <CardHeader
            title="Add Product Images"
            description="Upload high-resolution photos from your computer or link an external image URL. The first image becomes the primary thumbnail."
            action={
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setUploadMode("file")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    uploadMode === "file"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900",
                  )}
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode("url")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    uploadMode === "url"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900",
                  )}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Image URL
                </button>
              </div>
            }
          />
          <CardBody className="flex flex-col gap-4">
            <div className="max-w-md">
              <Input
                label="Alt Text / Caption (Optional)"
                placeholder={`e.g. ${productName} — front view`}
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
              />
            </div>

            {uploadMode === "file" ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => uploadingCount === 0 && fileInputRef.current?.click()}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
                  isDragging
                    ? "border-brand-500 bg-brand-50/50"
                    : "border-slate-300 bg-slate-50/60 hover:border-brand-400 hover:bg-slate-50",
                  uploadingCount > 0 && "pointer-events-none opacity-60",
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="hidden"
                  onChange={(e) => e.target.files && void uploadFiles(e.target.files)}
                />
                {uploadingCount > 0 ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
                    <p className="text-sm font-medium text-slate-900">
                      Uploading {uploadingCount} {uploadingCount === 1 ? "image" : "images"}...
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-slate-200">
                      <ImagePlus className="h-6 w-6 text-brand-600" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        <span className="text-brand-600 underline-offset-2 hover:underline">Click to browse</span> or drag
                        and drop images here
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Supports JPG, PNG, WEBP, GIF (max 5 MB per image). You can select multiple files at once.
                      </p>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Input
                    label="External Image URL"
                    type="url"
                    placeholder="https://example.com/images/product.jpg"
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (externalUrl.trim()) addUrlMutation.mutate();
                      }
                    }}
                  />
                </div>
                <Button
                  type="button"
                  loading={addUrlMutation.isPending}
                  disabled={!externalUrl.trim()}
                  onClick={() => externalUrl.trim() && addUrlMutation.mutate()}
                >
                  <Link2 className="h-4 w-4" /> Add Image URL
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader
          title={`Product Gallery (${images.length})`}
          description="The primary image appears in product lists, POS, and invoices."
        />
        <CardBody>
          {images.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
                <ImagePlus className="h-6 w-6 text-slate-400" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-900">No images uploaded yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Upload a photo above to display this product across the catalog and POS terminal.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {images.map((img) => {
                const resolvedSrc = resolveMediaUrl(img.image_url);
                return (
                  <div
                    key={img.id}
                    className={cn(
                      "group relative flex flex-col overflow-hidden rounded-xl border bg-white transition-shadow hover:shadow-md",
                      img.is_primary ? "border-brand-500 ring-2 ring-brand-500/20" : "border-slate-200",
                    )}
                  >
                    <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
                      <img
                        src={resolvedSrc}
                        alt={img.alt_text || productName}
                        onClick={() => setPreviewImage(img)}
                        className="h-full w-full cursor-pointer object-cover transition-transform duration-200 group-hover:scale-105"
                      />

                      {img.is_primary && (
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-medium text-white shadow-xs">
                          <CheckCircle2 className="h-3 w-3" />
                          Primary
                        </span>
                      )}

                      <div className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          title="View full size"
                          onClick={() => setPreviewImage(img)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/75 text-white backdrop-blur-xs hover:bg-slate-900"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            title="Delete image"
                            onClick={() => setDeletingImage(img)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-danger-600/90 text-white backdrop-blur-xs hover:bg-danger-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                      <p className="truncate text-xs text-slate-600" title={img.alt_text || productName}>
                        {img.alt_text || <span className="italic text-slate-400">No caption</span>}
                      </p>

                      {canManage && (
                        <Select
                          aria-label={`What ${img.alt_text || "this photo"} is used for on the website`}
                          className="h-8 px-2 text-xs"
                          options={ROLES}
                          value={img.role}
                          disabled={roleMutation.isPending}
                          onChange={(e) => roleMutation.mutate({ id: img.id, role: e.target.value as ImageRole })}
                        />
                      )}

                      {canManage && !img.is_primary && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          loading={setPrimaryMutation.isPending && setPrimaryMutation.variables === img.id}
                          onClick={() => setPrimaryMutation.mutate(img.id)}
                          className="w-full text-xs"
                        >
                          <Star className="h-3.5 w-3.5" /> Set as Primary
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      <Modal
        open={!!previewImage}
        onClose={() => setPreviewImage(null)}
        title={previewImage?.alt_text || productName}
        size="lg"
      >
        {previewImage && (
          <div className="flex flex-col items-center gap-3">
            <img
              src={resolveMediaUrl(previewImage.image_url)}
              alt={previewImage.alt_text || productName}
              className="max-h-[60vh] w-auto rounded-lg object-contain"
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deletingImage}
        title="Delete product image?"
        description="This image will be removed from the product gallery."
        confirmLabel="Delete Image"
        destructive
        loading={removeMutation.isPending}
        onConfirm={() => deletingImage && removeMutation.mutate(deletingImage.id)}
        onCancel={() => setDeletingImage(null)}
      />
    </div>
  );
}
