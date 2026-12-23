---
name: unicorn-studio
description: Use when working with Unicorn Studio WebGL scenes or the Unicorn Studio MCP server (https://mcp.unicorn.studio/mcp) — embedding, React/Next.js/Vue/Svelte SDK integration, responsive sizing, performance tuning, layering with UI, and fallbacks.
---

# Unicorn Studio — WebGL Scenes & MCP Integration Skill

## MCP Server Configuration

- **Remote MCP Endpoint**: `https://mcp.unicorn.studio/mcp`
- **Project config**: Registered in `.mcp.json` under `mcpServers["unicorn-studio"]`.
- **Capabilities (when connected via an OAuth-capable MCP client such as Cursor, Claude Code, or Codex)**:
  - Edit live Unicorn Studio scenes directly from your IDE (layers, WebGL effects, glass refraction, dither, particles, parameters).
  - Read and edit multi-pass GLSL shaders (Legend tier).
  - Generate variations and pull scene IDs or exported JSON directly into frontend components.
- **Note for Google AI Studio Build**: AI Studio Build does not natively connect to external OAuth remote MCP servers at runtime. Use the local `unicornstudio` SDK / embed patterns below once you have a Unicorn Studio `projectId` or exported scene JSON, or open this workspace in an MCP-capable client (Cursor / Claude Code) where `.mcp.json` is preconfigured.

---

## Official Framework SDK (`unicornstudio`)

Install the official package (bundles the SDK locally with code-splitting; no third-party CDN required):

```bash
npm install unicornstudio
```

### React (Vite / SPA)

```tsx
import UnicornScene from 'unicornstudio/react';

export function HeroBackground() {
  return (
    <div className="relative w-full h-[540px]">
      <UnicornScene
        projectId="YOUR_PROJECT_ID"
        width="100%"
        height="100%"
        scale={1}
        dpi={1.5}
        lazyLoad={true}
        production={true}
        altText="Interactive WebGL scene"
      />
    </div>
  );
}
```

### Next.js

```tsx
import UnicornScene from 'unicornstudio/next';
```
Same API as `unicornstudio/react`; ships as a Client Component so it can be rendered directly from Server Components.

### Vanilla JS / Any Framework (`mountScene`)

```ts
import { mountScene } from 'unicornstudio';

const handle = mountScene(element, {
  projectId: 'YOUR_PROJECT_ID',
  lazyLoad: true,
  production: true,
});

// Update props or pause dynamically
handle.update({ projectId: 'YOUR_PROJECT_ID', paused: true });

// Clean up on unmount
handle.destroy();
```

### Component & `mountScene` Options

| Option | Type | Default | Notes |
| --- | --- | --- | --- |
| `projectId` | `string` | — | Published embed ID (use this or `jsonFilePath`). |
| `jsonFilePath` | `string` | — | URL/path to self-hosted exported scene JSON. |
| `scale` | `number` | scene default | Render scale `0.25–1`; lower improves mobile GPU performance. |
| `dpi` | `number` | scene default | Pixel ratio cap (e.g. `1.25–1.5`). |
| `fps` | `number` | scene default | Frame rate ceiling (e.g. `45` or `60`). |
| `lazyLoad` | `boolean` | `true` | Defers init until container enters viewport. |
| `production` | `boolean` | `false` | Serves scene data from edge CDN for production builds. |
| `fixed` | `boolean` | automatic | Treats scene as fixed-position element. |
| `altText` | `string` | — | Fallback text inside `<canvas>` for SEO. |
| `ariaLabel` | `string` | — | `aria-label` on the `<canvas>`. |
| `paused` | `boolean` | `false` | Pauses rendering (pair with `prefers-reduced-motion`). |
| `variables` | `object` | — | Runtime values for published scene variables. |

---

## Vanilla HTML / UMD Embed Pattern

```html
<script src="https://cdn.jsdelivr.net/gh/hiunicornstudio/unicornstudio.js@v2.6.1/dist/unicornStudio.umd.js"></script>

<div
  style="width: 100%; height: 420px"
  data-us-project="YOUR_PROJECT_ID"
  data-us-lazyload="true"
  data-us-production="true"
  data-us-scale="0.75"
  data-us-dpi="1.25"
  data-us-fps="45"
></div>

<script>
  window.addEventListener('DOMContentLoaded', () => {
    window.UnicornStudio?.init();
  });
</script>
```

---

## Core Rules & Common Pitfalls

1. **Explicit container dimensions**: The scene container must have non-zero width and height in CSS or the canvas will not render.
2. **Boolean HTML attributes**: Pass `"true"` explicitly (e.g., `data-us-lazyload="true"`). Omit the attribute to disable; do not pass empty strings or `"false"`.
3. **Do not wrap with custom render loops or `IntersectionObserver`**: The SDK already handles offscreen pausing, resizing, tab visibility, and mouse tracking.
4. **WebGL context limits**: Keep scenes under 10 per page (browsers cap active WebGL contexts around ~16).
5. **Reduced motion & fallbacks**: Respect `prefers-reduced-motion` using `paused={prefersReducedMotion}` and keep a clean CSS background fallback behind the canvas for devices without WebGL.
6. **UI layering**: Place interactive foreground UI in a sibling container with `relative z-10` and `pointer-events-none` on decorative overlays so canvas mouse/hover events stay responsive where desired.
