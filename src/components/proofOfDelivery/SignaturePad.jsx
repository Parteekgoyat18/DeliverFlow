"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/**
 * Mobile-friendly signature capture — a plain canvas driven by Pointer
 * Events (covers touch/mouse/pen with one handler set, unlike separate
 * touch/mouse listeners), `touch-action: none` so drawing doesn't also
 * scroll the page. Always draws on a white surface regardless of theme
 * (matches OtpInput/Input's own hardcoded `bg-white` surfaces) since a
 * signature is meant to look the same on screen as it will on paper.
 */
export function SignaturePad({ onCapture, disabled }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  function pointFromEvent(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  const handlePointerDown = useCallback(
    (event) => {
      if (disabled) return;
      const canvas = canvasRef.current;
      canvas.setPointerCapture(event.pointerId);
      const context = canvas.getContext("2d");
      const { x, y } = pointFromEvent(canvas, event);
      context.beginPath();
      context.moveTo(x, y);
      drawingRef.current = true;
    },
    [disabled]
  );

  const handlePointerMove = useCallback((event) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    const { x, y } = pointFromEvent(canvas, event);
    context.lineWidth = 2.5;
    context.lineCap = "round";
    context.strokeStyle = "#18181b";
    context.lineTo(x, y);
    context.stroke();
    setHasDrawn(true);
  }, []);

  function stopDrawing() {
    drawingRef.current = false;
  }

  function clear() {
    const canvas = canvasRef.current;
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }

  function save() {
    if (!hasDrawn) return;
    onCapture(canvasRef.current.toDataURL("image/png"));
  }

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        width={600}
        height={220}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDrawing}
        onPointerLeave={stopDrawing}
        className={cn(
          "h-[140px] w-full touch-none rounded-md border-2 border-border bg-white",
          disabled && "opacity-50"
        )}
      />
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          disabled={disabled || !hasDrawn}
          onClick={clear}
        >
          Clear
        </Button>
        <Button
          type="button"
          size="sm"
          className="flex-1"
          disabled={disabled || !hasDrawn}
          onClick={save}
        >
          Save signature
        </Button>
      </div>
    </div>
  );
}
