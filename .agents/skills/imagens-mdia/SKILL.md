---
name: Imagens & Mídia
description: Otimização de imagens, formatos modernos, lazy loading, acessibilidade de mídia e estratégias de performance visual.
---

# Images & Media

> Every image that loads slowly, breaks layout, or lacks a description is a failure of craft.

## Scope
Use this skill when optimizing images, selecting formats, implementing lazy loading, handling responsive images, writing alt text, or auditing media performance.

## Principles
1. Performance First: Images are the #1 cause of slow pages
2. Accessibility Is Non-Negotiable: Every image needs an alt attribute
3. Format Matters: WebP/AVIF over JPEG/PNG
4. Lazy Load Everything Below the Fold
5. Prevent Layout Shift: Always declare dimensions

## Rules

### Image Formats
- DO: WebP as default format; AVIF where supported
- DO: PNG for images requiring transparency when AVIF/WebP not available
- DO: SVG for icons, logos, and illustrations
- DO: Provide JPEG fallback for older browsers
- DON''T: Use GIF for animations -- use video (MP4/WebM) or CSS instead

### Responsive Images
- DO: Use `srcset` with multiple sizes (480w, 800w, 1200w, 1600w)
- DO: Use `sizes` attribute to tell browser display size
- DO: Use `<picture>` element for art direction
- DO: Set `width` and `height` attributes to prevent layout shifts

### Lazy Loading
- DO: `loading="lazy"` on all images below the fold
- DO: `loading="eager"` and `fetchpriority="high"` on hero/LCP images
- DON''T: Lazy load the first visible image (LCP impact)

### Accessibility
- DO: Meaningful alt text describing content and purpose
- DO: Empty `alt=""` for decorative images
- DO: Never use "image of" or "photo of" in alt text
- DO: Captions for complex images (charts, diagrams)
- DON''T: Use text in images (use real text instead)

### Video & Audio
- DO: Use `<video>` with poster image (not GIF)
- DO: Add captions/subtitles for all video content
- DO: Autoplay only for muted, decorative video
- DO: Provide text alternatives for audio-only content

## Performance Targets
- LCP image: < 2.5s
- Total image payload: < 500KB for first viewport
- Use CDN for all static assets

## Checklist
- [ ] All images use WebP/AVIF with fallback
- [ ] Hero image has `fetchpriority="high"`
- [ ] Below-fold images use `loading="lazy"`
- [ ] All images have `width` and `height` attributes
- [ ] All meaningful images have descriptive alt text
- [ ] Decorative images have `alt=""`
- [ ] No GIF animations (replaced with video/CSS)
- [ ] Video has poster and captions
