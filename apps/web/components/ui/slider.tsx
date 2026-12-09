"use client"

import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { cn } from "cn"

/**
 * One-thumb slider. The control is 44px tall, so the whole row is a touch
 * target; the thumb has the standard focus ring. Pair it with −/+ buttons
 * (the editor's `StepperSlider`) for precise steps on touch screens.
 */
function Slider({
  className,
  thumbLabel,
  getAriaValueText,
  ...props
}: SliderPrimitive.Root.Props<number> & {
  /** Accessible name of the thumb (its `input`). */
  thumbLabel: string
  getAriaValueText?: SliderPrimitive.Thumb.Props["getAriaValueText"]
}) {
  return (
    <SliderPrimitive.Root data-slot="slider" className={cn("w-full", className)} {...props}>
      <SliderPrimitive.Control className="flex h-11 w-full touch-none items-center select-none data-disabled:opacity-50">
        <SliderPrimitive.Track className="relative h-1.5 w-full rounded-full bg-muted">
          <SliderPrimitive.Indicator className="rounded-full bg-primary" />
          <SliderPrimitive.Thumb
            getAriaLabel={() => thumbLabel}
            getAriaValueText={getAriaValueText}
            className={cn(
              "size-5 rounded-full border-2 border-primary bg-background shadow-sm transition-[box-shadow] duration-150",
              "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
              "data-dragging:shadow-md"
            )}
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
