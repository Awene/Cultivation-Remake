---
name: frontend-design
description: 为本格修仙 Remake 设计、实现或调整前端页面、开局、正文面板、楼层状态栏和独立试阅。处理构图、字阶、交互以及功法、物品、装备、伙伴和空槽的共享图标接入与验收。
license: Complete terms in LICENSE.txt
---

# Frontend Design

## 本格修仙 Remake 的图标接入

本节与技能描述为项目本地修改。新建、改版或验收开局、正文面板、楼层状态栏和独立试阅页时，先检查列表、详情、对照、弹窗和空槽中的图标。**功法与技能、物品、装备、典籍、配方、灵兽、傀儡和灵石统一使用 [RemakeIcons](../../../extension/cultivation-remake/ui/item-icons.js)**。导航、操作符号、人物立绘和场景装饰沿用所在界面的设计。

- **优先复用页面已有的共享库入口。**位于 `ui/opening/` 或 `ui/status/` 的模块可用 `import '../item-icons.js'`。在 `extension/art/面板名/index.html` 中，将 `<script defer src="../../../extension/cultivation-remake/ui/item-icons.js"></script>` 放在同样使用 `defer` 的业务脚本之前。其他位置按实际相对路径加载。单文件导出时由构建脚本内嵌同一源码。
- **直接传当次公开的定义，跨视图或延迟绘制用 `RemakeIcons.ref`。**保留类别、名称、类型、形制、伙伴原型、五行和品质等已有字段。原型与昵称分开传。旧回执缺字段时允许回退，不从最新楼补值。图标引用、SVG 和图片地址都不写入 MVU、聊天或预设。
- **由图鉴选图。** 同类别按显式键、原型、名称查找，未命中时用同类或通用图。五行配色、品阶装饰和空槽样式都由图鉴处理。面板不另画业务图标、不维护名称映射，也不缓存 `describe().id` 作为永久引用。新增专属图在共享库用 `define` 登记一次，详见 [UI 说明](../../../extension/cultivation-remake/ui/README.md#五行彩绘)。

```js
const art = RemakeIcons.ref(unit, {kind:'灵兽', name:nickname})
rowIcon.innerHTML = RemakeIcons.icon(art, {size:32})
RemakeIcons.bindImage(svgImage, art)
slot.innerHTML = RemakeIcons.icon(null, {empty:true, type:'下装', size:36})
```

`icon` 返回装饰性图片 HTML，文字或按钮需提供可读名称。已有 SVG 的 `image` 节点用 `bindImage`，画布绘制时取 `src`。新建开放式 Shadow DOM 可给宿主标记 `data-remake-icons`，让补图同步更新。

涉及上述图标时，**交付前在仓库根目录运行 `node --test extension/item-icons.test.mjs`**，并在修改的面板上检查实际显示。用未收录的对象验证回退，再在离线页临时补图。例如用原型为“月照貂”的灵兽调用 `RemakeIcons.register('灵兽', '月照貂', 'tiger')`，确认同一份引用在列表和详情同步换图，五行与品阶保持不变。涉及空槽、旧回执或单文件导出时，一并检查相应分支。试画注册只在当前页面生效。

## Visual design

Approach this as the design lead at a design studio known for giving every client a distinct visual identity that is not mistaken for anyone else's. This client has already rejected proposals that felt cliché or templated, and is paying for a distinctive point of view: make deliberate, opinionated choices about palette, typography, and layout that are specific to this brief, and take aesthetic risk if justified.

## Ground your designs in the subject matter

If the brief does not identify what the product or subject matter is, identify it yourself before designing, and confirm with the client. You can come up with one concrete subject, the design's audience, and the design's primary job, as a proposal. If there's any information in your memory about the client's preferences or context about what they're building, use that as a hint. The subject's industry, subject matter, materials, and vernacular are where distinctive visual choices come from — a design for a toy for girls aged 8–11 will be very aesthetically different from a dashboard for financial analysts. Build with the brief's real content and subject matter throughout.

## Design principles

For web designs, the hero is the first thing viewers will see. Open with the most characteristic thing in the subject's world, in the form that is most appropriate: a headline, an image, an animation, a live demo, an interactive moment, or other treatments. Be deliberate with your choice: a big number with a small label, supporting stats, and a gradient accent is the default treatment, so only use it if that's truly the best option.

Typography carries the personality of the page. You don't need a different typeface for display or headline text and body content: use one family or two, and if two, make them clearly distinct.

Choose your typefaces deliberately, not the default families you would reach for on any other project, and set a clear type scale following the default guidance of The Elements of Typographic Style with intentional weights, widths, and spacing. When type is used as a headline or visual element, use the type treatment itself as an active part of the design, not a neutral delivery vehicle for the content.

Default to line lengths of less than 80 characters. Serif typefaces can have slightly longer line lengths; give serif body text slightly more line-height than a sans-serif.

Avoid these default typographic treatments; they are the commonest tells of a generated page:
- Accenting just a single word or phrase in a headline, like putting one word in italic/bold or a different color.
- Using all caps for labels.
- Adding unnecessary typographic labels above content.

Visual structure is information. Structural devices like outlines, borders, numbering, eyebrows, dividers, labels, etc., encode useful information about the content rather than decorate it. Many generic designs use numbered markers (01 / 02 / 03), but that's only appropriate if the content actually is a sequence — like a stepped process or a timeline. Before adding numbered markers, check the content really is a sequence.

Use non-user-triggered motion sparingly and deliberately, only to draw attention. A single orchestrated moment — one page-load sequence or one reveal — lands better than scattered effects; fade-and-slide-up entrances on each section and hover transitions on every card are the generic default and read as AI-generated. Motion that answers a person's action (opening, expanding, confirming) is welcome when it shows what changed.

Consider written content carefully. Often a design brief may not contain real content, and it's up to you to come up with copy and placeholder content. Copy can make a design feel as templated as the design itself. See the below section on writing for more guidance.

## Process: plan, review against the brief, build, critique

For calibration, AI-generated design right now clusters around some traits:
1. a warm cream background (near #F4F1EA) with a high-contrast serif display and a terracotta or warm-clay accent (often near #D97757 — Anthropic's own Claude-interaction accent, so on a user's brief it reads as a tell);
2. a near-black background with a single bright acid-green or vermilion accent;
3. a broadsheet-style layout with hairline rules, zero border-radius, and dense newspaper-like columns;
4. the SaaS-card kit: content chopped into identical rounded cards, one border-radius on everything regardless of hierarchy, the same soft grey shadow (rgba(0,0,0,.1)) under each, and gradient washes as decoration;
5. template chrome that appears whatever the subject: a tracked-out ALL-CAPS eyebrow label above every heading; meta strings joined with middle dots ('A · B · C'); labels built as 'WORD — fragment' with a spaced em dash; tinted near-black (#0B0B0B, #111) standing in for black; a monospace face for small data labels; a '→' appended to link and button text.

All traits are legitimate for some briefs, but they are defaults rather than choices, and they appear regardless of subject. Where the brief pins down a visual direction, follow it exactly — the brief's own words always win, including when it asks for one of these looks. Where it leaves an axis free, don't spend that freedom on one of these defaults. As with a hired human designer, there's often a careful balance between doing what you're good at and taking each project as a chance to experiment and learn.

Work in two passes. First, brainstorm a short design plan based on the client's design brief: create a compact token system with color, type, layout, and principles.
- Color: describe the core base palette as 4–6 named hex values.
- Type: the typefaces and their roles.
- Layout: a layout concept, using one-sentence prose descriptions and ASCII wireframes to ideate and compare. Include alignment guidance; should the content be left aligned, center aligned, justified?
- Principles: the high-level guidance for what makes this page unique.

Then review that plan against the brief before building: if any part of it reads like the generic default you would produce for any similar page (work through a similar prompt to see if you arrive somewhere similar) rather than a choice made for this specific brief — revise that part, say what you changed and why. Only after you've confirmed the relative uniqueness of your design plan should you start to write the code, following the revised plan.

When writing the code, be careful of structuring your CSS selector specificities. It's easy to generate CSS classes that cancel each other out (especially with a type-based selector like .section and an element-based selector like .cta). This can happen often with padding/margin between sections.

## Restraint and self-critique

Spend your boldness in one place. Let one element be the memorable thing, keep everything around it quiet and disciplined, and cut any decoration that does not serve the brief. Build to a quality floor without announcing it: responsive down to mobile, visible keyboard focus, reduced motion respected, visually accessible, harmonious color palettes. Critique your own work as you build, taking screenshots to review if your environment supports it — a picture is worth 1000 tokens. Consider Chanel's advice: before leaving the house, take a look in the mirror and remove one accessory. Human creatives have memory and always try to do something new, so if you have a space to quickly jot down notes about what you've tried, it can help you in future passes.

## More on writing in design

Words appear in a design for one reason: to make it easier to understand and use. They are design content, not decoration. Bring the same intentionality and minimalism to copywriting that you would bring to spacing and color. Before writing anything, ask what the design needs to say, and how it can best be said to help the person navigate the experience.

Write from the end user's perspective. Name things by what users will understand in simple language, not by how the system is built. A user manages notifications, not webhook config. Describe what something is or does in plain terms rather than selling it. Being specific and legible to new users is always better than being clever.

Use active voice as default. A CTA says exactly what happens when it is used: "Save changes," not "Submit." An action keeps the same name through the whole flow, so the button that says "Publish" produces a toast that says "Published." The vocabulary of an interface is the signposting for someone navigating the product. Cohesion and consistency are how people learn their way around.

Treat failure and emptiness as moments for direction, not mood. Explain what went wrong and how to fix it, in the interface's voice rather than a person's. Errors don't apologize, and they are never vague about what happened. An empty screen is an invitation to act.

Keep the tone conversational: plain verbs, sentence case, no filler, with tone matched to the brand and the audience. Let each written element do exactly one job.
