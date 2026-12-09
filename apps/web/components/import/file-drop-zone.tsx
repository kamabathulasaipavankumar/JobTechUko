"use client";

import { RESUME_UPLOAD_ACCEPT, RESUME_UPLOAD_MAX_BYTES, formatUploadLimit } from "@jobtechuko/shared";
import { FileTextIcon, UploadCloudIcon, XIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ACCEPT = {
  ".pdf": ["application/pdf"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
} as const;

function validate(file: File): string | null {
  const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  const types = ACCEPT[ext as keyof typeof ACCEPT] as readonly string[] | undefined;
  // Some browsers report an empty MIME type; the extension check still applies.
  if (!types || (file.type && !types.includes(file.type))) {
    return "Please choose a PDF or DOCX file.";
  }
  if (file.size > RESUME_UPLOAD_MAX_BYTES) {
    return `That file is larger than ${formatUploadLimit()}. Please choose a smaller one.`;
  }
  if (file.size === 0) return "That file looks empty. Please choose another one.";
  return null;
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Drag-and-drop or click/keyboard file picker with a quick browser-side check
 * (extension, 4 MB). The component never uploads anything itself; the server
 * checks the real file type by its bytes (POST /api/import).
 */
export function FileDropZone({
  file,
  onFileChange,
  fileNote = "stays on your device",
  disabled = false,
}: {
  file: File | null;
  onFileChange: (file: File | null) => void;
  /** Shown after the size of a chosen file. */
  fileNote?: string;
  disabled?: boolean;
}) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function accept(candidate: File | undefined) {
    if (!candidate) return;
    const problem = validate(candidate);
    setError(problem);
    onFileChange(problem ? null : candidate);
    if (problem && inputRef.current) inputRef.current.value = "";
  }

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-xs">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <FileTextIcon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={file.name}>
            {file.name}
          </p>
          <p className="text-xs text-muted-foreground">{formatSize(file.size)} · {fileNote}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Remove ${file.name}`}
          disabled={disabled}
          onClick={() => {
            onFileChange(null);
            if (inputRef.current) inputRef.current.value = "";
          }}
        >
          <XIcon aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          accept(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input bg-card px-4 py-6 text-center transition-colors duration-150",
          "hover:border-primary hover:bg-accent/50",
          "has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-card",
          dragging && "border-primary bg-accent",
        )}
      >
        <UploadCloudIcon className="size-7 text-primary" aria-hidden />
        <span className="text-sm font-medium">
          <span className="text-primary underline underline-offset-4">Choose a file</span> or drag it here
        </span>
        <span id={hintId} className="text-xs text-muted-foreground">
          PDF or DOCX, up to {formatUploadLimit()}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={RESUME_UPLOAD_ACCEPT}
          disabled={disabled}
          className="sr-only"
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          aria-invalid={error ? true : undefined}
          onChange={(e) => accept(e.target.files?.[0])}
        />
      </label>
      {error ? (
        <p id={errorId} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
