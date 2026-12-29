import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ImagePlus,
  Loader2,
  Trash2,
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
          alt_text: productName,
          sort_order: images.length + i,
        });
        uploaded++;
      }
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
        alt_text: productName,
        sort_order: images.length,
      }),
    onSuccess: () => {
      setExternalUrl("");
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

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!canManage || uploadingCount > 0) return;
    if (e.dataTransfer.files?.length) {
      void uploadFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title="Photos"
          description="The first one shows in lists, at the counter and on bills. Below each photo, say what the website uses it for."
          action={
            canManage && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setUploadMode(uploadMode === "file" ? "url" : "file")}>
                {uploadMode === "file" ? "Use a link instead" : "Upload instead"}
              </Button>
            )
          }
        />
        <CardBody className="flex flex-col gap-5">
          {canManage && uploadMode === "url" && (
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Link to a photo"
                  type="url"
                  placeholder="https://"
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
              <Button type="button" variant="outline" loading={addUrlMutation.isPending} disabled={!externalUrl.trim()} onClick={() => addUrlMutation.mutate()}>
                Add
              </Button>
            </div>
          )}

          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {images.map((img, n) => {
              const what = img.alt_text || `Photo ${n + 1} of ${productName}`;
              return (
                <li key={img.id} className="flex flex-col gap-2">
                  <div className={cn("relative aspect-[4/5] overflow-hidden rounded-lg border bg-slate-100", img.is_primary ? "border-brand-500 ring-2 ring-brand-500" : "border-slate-200")}>
                    <button type="button" aria-label={`See ${what} larger`} onClick={() => setPreviewImage(img)} className="block h-full w-full cursor-zoom-in">
                      <img src={resolveMediaUrl(img.image_url)} alt={what} loading="lazy" className="h-full w-full object-cover" />
                    </button>
                    {img.is_primary && <span className="absolute bottom-2 left-2 rounded-md bg-primary px-1.5 py-0.5 text-xs font-medium text-on-primary">First</span>}
                    {canManage && (
                      <button
                        type="button"
                        aria-label={`Delete ${what}`}
                        title="Delete"
                        onClick={() => setDeletingImage(img)}
                        className="absolute top-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-surface text-slate-600 shadow-card hover:text-danger-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {canManage && (
                    <>
                      <Select
                        aria-label={`What ${img.alt_text || "this photo"} is used for on the website`}
                        options={ROLES}
                        value={img.role}
                        disabled={roleMutation.isPending}
                        onChange={(e) => roleMutation.mutate({ id: img.id, role: e.target.value as ImageRole })}
                      />
                      {!img.is_primary && (
                        <Button type="button" variant="ghost" size="sm" loading={setPrimaryMutation.isPending && setPrimaryMutation.variables === img.id} onClick={() => setPrimaryMutation.mutate(img.id)}>
                          Make it the first
                        </Button>
                      )}
                    </>
                  )}
                </li>
              );
            })}
            {canManage && uploadMode === "file" && (
              <li className={images.length ? undefined : "col-span-full"}>
                <input
                  ref={fileInputRef}
                  type="file"
                  aria-label="Add photos"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="hidden"
                  onChange={(e) => e.target.files && void uploadFiles(e.target.files)}
                />
                <button
                  type="button"
                  disabled={uploadingCount > 0}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    "flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-3 text-center transition-colors",
                    images.length ? "aspect-[4/5]" : "py-12",
                    isDragging ? "border-brand-500 bg-brand-50" : "border-slate-300 hover:border-slate-500",
                  )}
                >
                  {uploadingCount > 0 ? <Loader2 aria-hidden className="h-6 w-6 animate-spin text-brand-600" /> : <ImagePlus aria-hidden className="h-6 w-6 text-slate-400" strokeWidth={1.5} />}
                  <span className="text-sm font-medium text-slate-900">{uploadingCount > 0 ? `Adding ${uploadingCount}...` : images.length ? "Add photos" : "Choose photos, or drop them here"}</span>
                  <span className="text-[13px] text-slate-500">Up to 5 MB each</span>
                </button>
              </li>
            )}
          </ul>
          {!images.length && !canManage && <p className="py-6 text-center text-sm text-slate-500">No photos yet.</p>}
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
        title="Delete this photo?"
        description="It also leaves the website."
        confirmLabel="Delete it"
        destructive
        loading={removeMutation.isPending}
        onConfirm={() => deletingImage && removeMutation.mutate(deletingImage.id)}
        onCancel={() => setDeletingImage(null)}
      />
    </div>
  );
}
