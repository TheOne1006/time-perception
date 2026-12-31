# Lynx Canvas V2 缺失方法

兴趣卡和使用 Lynx 渲染的落地页在屏上 Canvas 绘制时，按 `getContext()` 的类型避开下表中的方法。WebView 页面按自身能力实现。

| Context | 缺失方法 | 替代写法 |
| --- | --- | --- |
| `2d` | `roundRect` | Build the rounded path with moveTo(), lineTo(), arcTo() and closePath(). |
| `2d` | `createConicGradient` | Pre-render a fixed gradient as an image. |
| `2d` | `drawFocusIfNeeded` | Draw the focus indicator from application focus state. |
| `2d` | `reset` | Isolate drawing state with save() and restore(). Clear pixels with clearRect() and start a fresh path with beginPath(). |
| `2d` | `getContextAttributes` | Keep the requested 2D options at initialization. |
| `2d` | `isContextLost` | Handle initialization failure when obtaining the 2D context. |
| `webgl`, `webgl2` | `drawingBufferStorage` | Use the default drawing buffer or an application-managed framebuffer suited to the requested format. |

<!-- Generated from fe/lynx-miniapp-skills@3f7d7a6a7f45e61cfe5d4af43b7d0f10430e89a7 lynx-miniapp-resource/skills/lynx-miniapp/skill/references/canvas-context-methods.json -->
