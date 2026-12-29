"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export interface QueuedProductImage {
  id: string;
  file: File;
  previewUrl: string;
  alt: string;
}

interface ProductImageDropzoneProps {
  images: QueuedProductImage[];
  onChange: (nextImages: QueuedProductImage[]) => void;
  disabled?: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function makeImageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function ProductImageDropzone({
  images,
  onChange,
  disabled = false,
}: ProductImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Clean up object URLs on unmount only (removals revoke individually).
  const latestImagesRef = useRef(images);
  useEffect(() => {
    latestImagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => {
      for (const img of latestImagesRef.current) {
        URL.revokeObjectURL(img.previewUrl);
      }
    };
  }, []);

  function addFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setValidationError(null);

    const added: QueuedProductImage[] = [];
    const errors: string[] = [];

    for (const file of Array.from(fileList)) {
      const lowerName = file.name.toLowerCase();
      const mime = file.type.toLowerCase();

      if (mime === "image/svg+xml" || mime.includes("svg") || lowerName.endsWith(".svg")) {
        errors.push(`"${file.name}" rejected: SVG uploads are not allowed.`);
        continue;
      }

      if (!ALLOWED_MIME_TYPES.has(mime)) {
        errors.push(`"${file.name}" rejected: only JPEG, PNG, WebP, or GIF allowed.`);
        continue;
      }

      if (file.size === 0) {
        errors.push(`"${file.name}" rejected: file is empty.`);
        continue;
      }

      if (file.size > MAX_IMAGE_BYTES) {
        errors.push(`"${file.name}" rejected: exceeds 5 MB limit.`);
        continue;
      }

      added.push({
        id: makeImageId(),
        file,
        previewUrl: URL.createObjectURL(file),
        alt: "",
      });
    }

    if (errors.length > 0) {
      setValidationError(errors.join(" "));
    }

    if (added.length > 0) {
      onChange([...images, ...added]);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled) return;
    addFiles(e.dataTransfer.files);
  }

  function handleRemove(id: string) {
    const target = images.find((img) => img.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onChange(images.filter((img) => img.id !== id));
  }

  function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) return;
    const next = [...images];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(targetIndex, 0, item);
    onChange(next);
  }

  function handleAltChange(id: string, alt: string) {
    onChange(images.map((img) => (img.id === id ? { ...img, alt } : img)));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-stone-800">Images</span>
        {images.length > 0 && (
          <span className="text-xs text-stone-500">
            {images.length} selected · First image is Main
          </span>
        )}
      </div>

      {/* Crema-style dashed upload dropzone */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => {
          if (!disabled) inputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
          dragging
            ? "border-emerald-600 bg-emerald-50/70"
            : "border-stone-300 bg-stone-50/70 hover:border-emerald-600/60 hover:bg-stone-50"
        } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          disabled={disabled}
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-stone-200/80 text-stone-600">
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z"
            />
          </svg>
        </div>

        <p className="text-sm text-stone-600">
          <span className="font-semibold text-emerald-800">Click to upload</span>{" "}
          or drag and drop
        </p>
        <p className="mt-1 text-xs text-stone-400">
          PNG, JPG, WebP or GIF (max. 5 MB each · auto-converted to WebP · SVG not allowed)
        </p>
      </div>

      {validationError && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {validationError}
        </p>
      )}

      {/* Gallery preview grid */}
      {images.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {images.map((img, index) => (
            <div
              key={img.id}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white"
            >
              <div className="relative aspect-square w-full overflow-hidden bg-stone-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.previewUrl}
                  alt={img.alt || img.file.name}
                  className="h-full w-full object-cover"
                />
                {index === 0 && (
                  <span className="absolute left-2 top-2 rounded-full bg-emerald-800/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow-sm">
                    Main
                  </span>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemove(img.id)}
                  aria-label={`Remove ${img.file.name}`}
                  className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-stone-700 shadow-sm hover:bg-red-50 hover:text-red-700"
                >
                  ×
                </button>
              </div>

              <div className="space-y-2 p-2.5">
                <input
                  type="text"
                  disabled={disabled}
                  value={img.alt}
                  maxLength={160}
                  onChange={(e) => handleAltChange(img.id, e.target.value)}
                  placeholder="Alt text (defaults to name)"
                  className="w-full rounded-md border border-stone-200 px-2 py-1 text-xs text-stone-700 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                />

                <div className="flex items-center justify-between text-[11px] text-stone-500">
                  <span className="truncate">{formatBytes(img.file.size)}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={disabled || index === 0}
                      onClick={() => handleMove(index, -1)}
                      aria-label="Move image left"
                      className="rounded border border-stone-200 px-1.5 py-0.5 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={disabled || index === images.length - 1}
                      onClick={() => handleMove(index, 1)}
                      aria-label="Move image right"
                      className="rounded border border-stone-200 px-1.5 py-0.5 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                    >
                      →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
