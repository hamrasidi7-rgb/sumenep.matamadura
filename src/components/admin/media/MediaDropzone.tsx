"use client";

import { ImageUp } from "lucide-react";
import { useRef, useState } from "react";

import { ACCEPTED_IMAGE_LABEL, ACCEPTED_IMAGE_TYPES } from "./upload-client";

// Shared drag-and-drop area + "Pilih file" button for the Media Library page
// and the photo picker modal. It only hands the chosen files to `onFiles`.

export function MediaDropzone({
  multiple = false,
  onFiles,
  disabled = false,
  compact = false,
  title,
  hint,
}: {
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  compact?: boolean;
  title?: string;
  hint?: React.ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  function emit(list: FileList | null) {
    if (!list || list.length === 0 || disabled) return;
    const files = Array.from(list);
    onFiles(multiple ? files : files.slice(0, 1));
  }

  return (
    <div
      data-testid="media-dropzone"
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        depth.current += 1;
        setOver(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = disabled ? "none" : "copy";
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        depth.current = 0;
        setOver(false);
        emit(e.dataTransfer.files);
      }}
      className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed text-center transition-colors ${
        compact ? "gap-2 px-4 py-6" : "gap-3 px-6 py-12"
      } ${over ? "border-brand bg-blush/60" : "border-line bg-warm/50 hover:border-ink/30"} ${disabled ? "opacity-60" : ""}`}
    >
      <span
        className={`flex items-center justify-center rounded-full bg-paper text-brand shadow-sm ${compact ? "size-10" : "size-14"}`}
        aria-hidden
      >
        <ImageUp className={compact ? "size-5" : "size-6"} />
      </span>
      <div className="space-y-1">
        <p className={`font-display font-semibold text-ink ${compact ? "text-base" : "text-lg"}`}>
          {title ?? "Seret & lepas foto di sini"}
        </p>
        <p className="text-sm text-muted">
          atau{" "}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className="font-semibold text-brand underline-offset-2 hover:underline"
          >
            pilih file dari perangkat
          </button>
        </p>
      </div>
      <p className="text-xs text-muted">
        {ACCEPTED_IMAGE_LABEL}
        {multiple ? " · bisa beberapa sekaligus" : ""}
      </p>
      {hint && <div className="text-xs text-muted">{hint}</div>}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES}
        multiple={multiple}
        disabled={disabled}
        aria-label="Pilih file foto"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          emit(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
