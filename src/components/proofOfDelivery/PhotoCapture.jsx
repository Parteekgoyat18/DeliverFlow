"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { resizeImageFile } from "@/lib/imageResize";

/**
 * Camera-first photo capture — `capture="environment"` hints the mobile
 * browser to open the rear camera directly rather than a generic file
 * picker (desktop browsers just ignore it and show a file picker, which is
 * fine as a fallback). Every selected file is resized/compressed
 * client-side before `onCapture` fires, so the base64-JSON transport this
 * app uses for uploads never carries a full-resolution phone photo.
 */
export function PhotoCapture({ onCapture, disabled }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setIsProcessing(true);
    setError(null);
    try {
      const dataUri = await resizeImageFile(file);
      setPreview(dataUri);
      onCapture(dataUri);
    } catch {
      setError("Couldn't process that photo — please try again.");
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={disabled}
        onChange={handleFileChange}
        className="sr-only"
      />
      {preview ? (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URI preview, not a next/image-eligible remote asset */}
          <img
            src={preview}
            alt="Delivery photo preview"
            className="h-40 w-full rounded-md border border-border object-cover"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            Retake photo
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          isLoading={isProcessing}
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          Take delivery photo
        </Button>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
