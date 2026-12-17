import type { ResumeLayout, ResumeStyle } from "../schemas/style";
import type { OriginalLayout } from "../schemas/style";
import type { Resume } from "../schemas/resume";

/**
 * "Your original layout": the layout detected in an imported PDF
 * (`meta.style.originalLayout`), used as a template. Only the properties the
 * detector was sure of are applied, on top of First Step; everything it left
 * out keeps First Step's choice. The student's own style settings (font,
 * sizes, Advanced layout, section renames) always win over the profile.
 */

/** Whether "Your original layout" is the chosen template (a profile exists and is switched on). */
export function isOriginalLayoutActive(meta: Pick<Resume["meta"], "style">): boolean {
  return !!meta.style?.useOriginalLayout && !!meta.style.originalLayout;
}

/** The detected options as style settings (section order is applied to `meta` when chosen, not here). */
export function originalLayoutStyle(profile: OriginalLayout): ResumeStyle {
  const { sectionOrder: _order, font, headerAlign, dateFormat, accent, ...layout } = profile.options;
  void _order;
  const style: ResumeStyle = { font, headerAlign, dateFormat, accent, layout: defined(layout) as ResumeLayout };
  return defined(style) as ResumeStyle;
}

/**
 * The style every renderer uses: with "Your original layout" chosen, the
 * profile's options under the student's own settings (each set value wins; a
 * section the student renamed keeps their title). Otherwise the style as is.
 */
export function effectiveStyle(style: ResumeStyle | undefined): ResumeStyle | undefined {
  if (!style?.useOriginalLayout || !style.originalLayout) return style;
  const base = originalLayoutStyle(style.originalLayout);
  const own = defined(style) as ResumeStyle;
  const titles = { ...base.layout?.sectionTitles, ...defined(style.layout?.sectionTitles ?? {}) };
  const layout = defined({
    ...base.layout,
    ...defined(style.layout ?? {}),
    sectionTitles: Object.keys(titles).length ? titles : undefined,
  }) as ResumeLayout;
  return { ...base, ...own, layout: Object.keys(layout).length ? layout : undefined };
}

/** The style without the original-layout choice (the profile stays): what another template renders with. */
export function withoutOriginalLayout(style: ResumeStyle | undefined): ResumeStyle | undefined {
  if (!style?.useOriginalLayout) return style;
  const { useOriginalLayout: _on, ...rest } = style;
  void _on;
  return rest;
}

function defined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/**
 * "Reset to template defaults": clears the student's own style settings, but
 * never the detected profile, and keeps "Your original layout" chosen when it
 * was (its values are then the defaults). Undefined when nothing is left.
 */
export function resetOwnStyle(style: ResumeStyle | undefined): ResumeStyle | undefined {
  if (!style?.originalLayout) return undefined;
  return style.useOriginalLayout ? { originalLayout: style.originalLayout, useOriginalLayout: true } : { originalLayout: style.originalLayout };
}
