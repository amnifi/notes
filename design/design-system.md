# Notes design system

The rules, tokens and components behind the app's look and feel. Tokens live in
[`src/app/globals.css`](../src/app/globals.css); shared components live in
`src/components/ui`, `src/components/app` and `src/components/brand`. When this
doc and the code disagree, the code wins — update this doc in the same change.

## Direction

**A native-feeling Mac app, airy and friendly** (in the spirit of Things):
calm and quiet, built from layout proportions, surface luminance, hairlines
and generous spacing rather than decoration. Icons are bare glyphs, never
inside boxes or tiles; section colour lives on the glyph itself. Writing and reading stay calm and distraction-free. No fake window
chrome (no red/amber/green "traffic lights"): it has to look right in a
browser tab and as an installed PWA window. Phones (below `md`) keep their own
touch-first layout.

| Decision | Choice |
| --- | --- |
| Personality | macOS: calm, crisp, restrained |
| Colour | **60 / 30 / 10 "Whisper"**: pure white/black (60%), achromatic Whisper secondary (30%), indigo accent (10%) |
| Density | Airy: 30px column rows and 14px text, 40px rail icons, 42px toolbars, 13px toolbar and control text; ≥ 40px touch targets on phones |
| Shapes | 6px controls, 8–9px fields and cards, 10–12px popovers and dialogs |
| Motion | Quick (≤ 320ms), never while typing |
| Icons | Lucide outline, bare (no tiles). Section glyphs take their section colour (rail when current, phone tab when current, list rows, page titles); utilities stay `muted-foreground` |
| Illustration | Custom SVG spots in empty, error, success and onboarding states only |
| Lists | Open lists: hairline dividers, no boxed frame; list ↔ cards, remembered per section |

## Non-negotiables

### Base surfaces (60 / 30 / 10)

- **60% primary — light: pure white `#FFFFFF`; dark: pure black `#000000`.**
  The page, toolbars, the editor canvas, the notes list, the chat thread,
  cards, dialogs, menus, popovers, drawers and inputs (`bg-background`,
  `bg-card`, `bg-popover`, `bg-paper`).
- **30% secondary — "Whisper": `#FAFAFA` / `#0B0B0B`, 0% saturation**
  (`bg-sidebar`). The icon rail, the docked Assistant inspector,
  the Settings sidebar, grouped settings cards, callouts, inline code and
  calm icon tiles. The doc tab strip sits on `bg-tab-strip` (`#F7F7F7` /
  `#070707`) behind the active white/black tab.
- **10% accent — indigo `#5856D6` / `#7D7AFF`** (`primary`): the soft
  `bg-primary/12` highlight on the open doc and the current Settings page,
  primary buttons, switches, focus rings, New (+) and selection. Section hues
  (`notes`, `docs`, `assistant`, `tags`, …) colour bare glyphs only, never a
  surface; status (success, warning, destructive) as usual.
- Editor code blocks are the one exception (`--code-base`, see Editor).
- Never use a gradient, blur glass or image as a container background, or a
  chromatic tint as a surface.
- Build hierarchy from surface luminance, type, spacing, 1px hairlines
  (`border`, `ring-1 ring-border`) and restrained elevation.

### State fills

`bg-muted`, `bg-secondary`, `bg-accent`, `bg-sidebar-accent`, `bg-primary/10`
and the `bg-sidebar-hover` wash are only for:

- hover, pressed and selected states
- active tab pills
- chips and badges
- icon tiles, toggles and progress tracks
- skeletons

### Typography

- **Geist** for all interface text and **Geist Mono** for code (`--font-sans`
  and `--font-mono`, loaded with `next/font/google` in the root layout).
- Don't add another font.

### Colour that carries meaning

Chrome is monochrome; colour stays where it carries meaning in content:

- inline code is red
- callouts get a coloured left accent on a Whisper hairline card
- tables get accent value badges and a hairline
- status dots and pills (saved, offline, errors) keep their colour
- section hues (`notes`, `docs`, …) remain as tokens for content and empty
  states, but source-list, toolbar, settings and list icons are monochrome

## Colour tokens

### Core palette

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` / `paper` / `card` / `popover` | `#FFFFFF` | `#000000` | 60% primary surfaces |
| `sidebar` | `#FAFAFA` | `#0B0B0B` | 30% Whisper secondary: icon rail, inspector, settings sidebar and grouped cards, callouts |
| `tab-strip` | `#F7F7F7` | `#070707` | The doc tab strip behind the active tab |
| `foreground` (also `card-`, `popover-`, `sidebar-foreground`) | `#111111` | `#F5F5F5` | Body text |
| `muted-foreground` | `#666666` | `#9B9B9B` | Secondary text and monochrome chrome icons |
| `primary` (also `sidebar-primary`, `ring`) | `#5856D6` | `#7D7AFF` | 10% accent: selection, primary buttons, switches, focus, links |
| `primary-foreground` | `#FFFFFF` | `#FFFFFF` | Text on the accent |
| `secondary` / `accent` | `#F2F2F2` | `#161616` | Neutral state fill (`secondary-foreground` `#111111` / `#F5F5F5`) |
| `muted` | `#F2F2F2` | `#141414` | Hover fills, segmented-control tracks, chips, skeletons |
| `sidebar-accent` | `#EFEFEF` | `#181818` | Personal space initial, avatar fallback |
| `sidebar-hover` | `#F0F0F0` | `#1A1A1A` | Hover wash on column rows and list rows (`/60`) |
| `border` / `sidebar-border` | `#EBEBEB` | `#1C1C1C` | 1px hairlines and pane dividers |
| `input` | `#DCDCDC` | `#2A2A2A` | Field and raised-button borders |
| `destructive` | `#D9383A` | `#FF5C5C` | Errors, destructive confirms, inline code |
| `success` | `#28CD41` | `#32D74B` | Saved dot, online presence |
| `warning` | `#D97706` | `#FFB547` | Offline, attention |
| `scrollbar` | `#000000` | `#FFFFFF` | Scrollbar thumbs: slim 6px, fully rounded, at 16% (28% when the area is hovered, 42% while dragged), no track; Firefox gets `scrollbar-width: thin`. Set globally in `globals.css` |
| `coral` | `#FF6B5B` | `#FF8A7D` | Supporting accent |
| `highlight` | `#FFF0BB` | `#4D3900` | Highlighted text in the editor |
| `lime` | `#B5E61D` | `#C6F03A` | Sparks, highlights, success moments (`lime-foreground` for text on it) |
| `diagram-connector` | `#8F889F` | `#9D95B2` | Mermaid connectors and arrowheads |
| `diagram-outline` | `#BCAEF2` | `#6A53A8` | Mermaid node and decision outlines |
| `diagram-yes` / `-soft` | `#157347` / `#EDF8F1` | `#75D5A0` / `#10251B` | Mermaid yes chips, and the node a yes leads to |
| `diagram-no` / `-soft` | `#986013` / `#FFF5E7` | `#EDBD76` / `#2B2010` | Mermaid no chips |
| `diagram-soft` | `#F1EDFF` | `#21173B` | Mermaid decision fill, edge labels, tile, active tab |
| `table-accent` | `#6542DC` | `#B9A5FF` | Editor tables: value badges, controls |
| `table-accent-soft` | `#F1EDFF` | `#21173B` | Editor tables: badge, tile, active cell and selection fill |
| `table-hairline` | `#D7CDF9` | `#4A376D` | Editor tables: the frame's top edge and the header rule |
| `table-hover` | `#FAF8FF` | `#100B19` | Editor tables: row hover |
| `table-spark` | `#A0C51C` | `#C5ED58` | Editor tables: the tile's tiny sparkle |

### Section hues

Kept as tokens for empty states, content accents and older call sites, but no
longer used as surfaces or tiles in chrome (rail, toolbars, tab bar, settings),
which is monochrome. Controls use the indigo accent.

| Section | Light | Dark |
| --- | --- | --- |
| `notes` | `#F2762E` (tangerine) | `#FF9A5C` |
| `docs` | `#2F7FE0` (blue) | `#6AAEFF` |
| `reminders` | `#EF4B5C` (coral red) | `#FF7A86` |
| `assistant` | `#A63EE8` (magenta violet) | `#D07BFF` |
| `tags` | `#0D9E94` (teal) | `#3FD6C8` |

### Hue utilities

Set the hue on a parent, then use the derived utilities:

```tsx
<div className="hue-reminders">
  <span className="bg-hue-soft text-hue ring-1 ring-hue ring-inset">
    <BellIcon className="fill-hue-soft" />
  </span>
</div>
```

| Utility | Effect |
| --- | --- |
| `hue-notes`, `hue-docs`, `hue-reminders`, `hue-assistant`, `hue-tags`, `hue-primary`, `hue-muted` | Set `--hue` |
| `text-hue` / `bg-hue` / `border-hue` | Use the hue as-is |
| `bg-hue-soft` | A 13% hue tint, for tiles and pills |
| `ring-hue` | A 28% hue ring |
| `fill-hue-soft` | Duotone fill for Lucide icons |

In TypeScript, `hueClass` and `NavHue` live in
`src/components/app/nav-config.ts`.

### Status colours

`success`, `warning`, `info`, `destructive` and `tip` are each tuned for both
themes. Tile, pill and dot classes per tone are in `src/components/brand/tone.ts`.

### Charts

`chart-1` … `chart-5`: indigo, blue, green, amber, coral.

## Typography

Geist and Geist Mono are variable fonts with weights 100–900. The named weights are remapped a step lighter in
`globals.css` (`medium` 450, `semibold` 500, `bold` 550, `extrabold` 600,
`black` 650); use the classes, not raw numbers. Build hierarchy with size, weight and
spacing.

| Role | Classes |
| --- | --- |
| Toolbar title | `text-[0.8125rem] font-semibold` |
| Page title (`PageHeader`) | `text-[1.75rem]/tight font-bold tracking-tight`, an optional bare section glyph in its hue |
| Home greeting | `text-[1.75rem]/tight sm:text-[2rem]/tight font-bold`, with a sun or moon glyph |
| Column row (tree, open docs, settings) | `text-sm`, `font-semibold` when current |
| Column heading (Docs, Notes) | `text-[0.9375rem] font-bold tracking-tight` |
| Group heading (Open, Documents) | `text-[0.8125rem] font-bold text-foreground` |
| Home section heading | `text-[1.0625rem] font-bold` beside a bare glyph |
| Section heading | `text-sm font-semibold` (settings groups: `text-xs text-muted-foreground`) |
| Card title | `text-[0.8125rem]`–`text-base`, `font-semibold` |
| List group header (notes) | `text-[0.625rem] font-semibold tracking-wider uppercase text-muted-foreground` |
| Editor title | `text-[1.625rem]/[1.2] font-bold tracking-[-0.025em]`; Focus mode `md:text-[2rem]/[1.15]` |
| Editor eyebrow | Phones only: `text-[0.6875rem] font-semibold tracking-[0.12em] uppercase text-muted-foreground`; desktop has the toolbar breadcrumbs |
| Body | `text-sm` / `text-[0.9375rem]`; the editor uses `1.0625rem/1.7` on phones and `base/1.7` from `md` up |
| Meta | `text-xs text-muted-foreground` (`text-[0.6875rem]` from `md`) |

Use `text-balance` for headings and `text-pretty` for body text; both are
applied globally (headings, paragraphs and `data-slot` titles and descriptions,
except inside the editor). Use `tabular-nums` for counts, dates, times and
sizes; `time`, `table`, `kbd` and `Badge` have it already. Truncate or
`line-clamp-*` long titles; never let them push layout.

## Shape

`--radius` is 8px.

| Class | Radius | Use |
| --- | --- | --- |
| `rounded-[4px]` / `rounded-sm` | 4px | `Kbd`, tab close buttons |
| `rounded-[5px]` | 5px | Menu items, segmented-control segments, format-bar buttons |
| `rounded-[6px]` / `rounded-md` | 6px | Buttons, inputs, source-list rows, toolbar buttons |
| `rounded-lg` | 8px | Icon tiles, callouts |
| `rounded-[9px]` | 9px | Cards, list containers, grouped settings cards |
| `rounded-xl` | 10px | Popovers, menus, dialogs, the command palette, the composer (`rounded-[10px]`) |
| `rounded-t-2xl` | 12px | Phone bottom drawers |
| `rounded-full` | pill | Avatars, status dots, phone-only round buttons |

## Elevation

Hierarchy comes from surfaces and 1px borders first. Shadows only lift things
that float.

| Token | Use |
| --- | --- |
| `shadow-soft` | The segmented-control thumb, raised buttons |
| `shadow-card` | Rare raised states |
| `shadow-float` | Popovers, menus, dialogs, the floating doc bar (dark adds a 1px white/8% edge) |

Raised macOS buttons use a hairline plus a 0.5px inset highlight (see
`Button`). `shadow-glow` and `shadow-lift` are kept as aliases of
`shadow-soft` / `shadow-card` and must not be used in new code. Overlays use
`bg-black/25` (light) and `bg-black/70` (dark), with no blur.

## Spacing and layout

- Desktop pages open with a 42px `WindowToolbar`, then the page container:
  `mx-auto w-full max-w-5xl px-4 pt-6 pb-10 sm:px-6 sm:pt-10 md:pt-6 lg:px-8`
  (the app's `<main>` has no bottom padding from `md`; scrolling pages add
  `pb-10`, panes that fill the window add none). Home uses `max-w-4xl`;
  Settings and Admin content sits at `max-w-3xl` beside their sidebar.
- Vertical rhythm: `gap-6` / `gap-8` between sections, `gap-3` inside a section.
- Touch targets: ≥ 40px on phones (`h-10 md:h-7` is the usual pattern); the reminder Home and panel use 44px.
- `pb-safe-nav` clears the phone tab bar and the home indicator; `pb-safe` covers
  the safe area alone.
- No horizontal page scroll at 360px; wide content scrolls inside its own frame.

## Motion

| Token | Value | Use |
| --- | --- | --- |
| `--motion-fast` | 120ms | Presses, hovers |
| `--motion-base` | 200ms | Menus, toggles, switches |
| `--motion-slow` | 320ms | Sheets, page content arriving |
| `ease-out` | `cubic-bezier(.22,1,.36,1)` | Things arriving |
| `ease-spring` | `cubic-bezier(.34,1.4,.64,1)` | Things that land with a little give |
| `ease-snap` | `cubic-bezier(.2,0,0,1)` | State changes the user caused |

### Animation utilities

| Utility | Use |
| --- | --- |
| `pressable` | Press scale for any tappable surface |
| `animate-rise` | Enters by rising and fading in |
| `animate-pop` | Badges and dots appearing |
| `animate-fade` | Fades in |
| `animate-wiggle` | Playful nudge |
| `animate-check` | Tick popping in |
| `animate-burst` | Completion ring |
| `animate-draw` | SVG stroke drawing in |
| `animate-float` | Slow illustration float |
| `skeleton-sweep` | Skeleton sweep: a band that slides as a transform |

### Motion

Motion 14 (`motion/react`, formerly Framer Motion) is wrapped by `MotionProvider`
(`src/components/app/motion-provider.tsx`), which applies
`reducedMotion="user"` and the app spring. Use it for:

- shared-layout indicators (`layoutId`): the phone tab-bar pill and the phone
  settings tabs
- `AnimatePresence` exits, such as completed reminders folding away

Use plain CSS for everything simpler.

### Page changes

Section changes use a React `ViewTransition` (`page-transition.tsx`). The old
page fades out and the new one rises in.

### Rules

- Never delay an action for an animation. Run the action first, then animate
  (for example, reminder completion).
- Nothing moves inside the editor while typing; the save state changes colour
  and icon only.
- Animate entries once. Don't re-animate on rerender or on each stream chunk.
- Animate only `transform` and `opacity` (colour and border on small controls).
  Never animate width, height, position, margin or padding: bars slide a
  full-width fill with `translateX`, panels that open and close fade, the side
  panel slides while the page takes its place at once.
- Looping animations pause while off-screen (`PauseOffscreenLoops`, mounted in
  the root layout). New loops need nothing extra.
- `prefers-reduced-motion` is honoured globally in CSS, and by `MotionConfig` for
  Motion.

## Icons and illustration

- **Icons:** Lucide only, always bare: no tile, square or card behind a
  glyph in navigation, lists or titles. 16px (`size-4`) in column rows,
  toolbars and buttons, 18px in list rows on phones, 20px on the rail, 24px
  in the phone tab bar.
  - Stroke about 1.8–2 (2.2 when current). Section glyphs carry their hue:
    notes orange (`text-notes`), docs blue (`text-docs`, folders with a
    `fill-docs/15`), the assistant violet, tags green, pinned amber. Rail and
    tab-bar glyphs are grey until current. Utilities (Search, Trash,
    Settings, sort, filters) stay `text-muted-foreground`.
  - `ItemTile` (`item-list.tsx`) and `DocTile` (`doc-tile.tsx`) are bare
    kind glyphs in their hue, despite the names.
- **Icon tiles:** `IconTile` (`brand/primitives.tsx`) is left for settings
  rows, dialogs and status cards only (a Whisper tile, monochrome icon); never
  in navigation or lists.
- **Illustrations:** `<Illustration kind=… />` (`brand/illustrations.tsx`),
  drawn with the `.illo` classes in `globals.css`.
  - Paper cards on a hue wash, a lime `spark`, and a slow float.
  - They are decorative (`aria-hidden`); the copy beside them carries the
    meaning.
  - Kinds: notes, docs, reminders, search, trash, pinned, shared, tags,
    assistant, team, error, lost, done.
- **Logo:** Amnifi family mark (Orbit kit). `LogoMark` is a lowercase "n" in ivory with a
  gold dot `#FFC53D` on an ink tile (`--mark`, `--mark-glyph`, `--mark-dot`; tile corner 25%,
  glyph 66% of the tile). `Logo` adds the lockup "amnifi notes": "amnifi"
  regular in `muted-foreground`, "notes" bold, both lowercase in Bricolage
  Grotesque (`font-brand`, the only place that face is used), tracking −3.5%.
  `app/icon.svg`, `favicon.ico`, the apple icons and `public/icons/*` show the
  same mark.
- **Third-party marks:** `GoogleMark` (`brand/google-mark.tsx`) keeps Google's
  own four colours, the one place literal colours are allowed. Show it at
  `size-4` inside an outline button or on a white `rounded-xl` bordered tile.

## Components

### Primitives (`src/components/ui`)

| Component | Notes |
| --- | --- |
| `Button` | `rounded-[6px]`, `font-medium`. Phones keep touch sizes; from `md` controls shrink: `xs` h-7→6, `sm` h-8→7, `default` h-9→7.5, `lg` h-11→8.5, `icon` 9→7, `icon-sm` 8→7, `icon-xs` 7→6, `icon-lg` 11→8. Variants: `default` (accent with a 0.5px inset highlight, no glow), `outline` (raised macOS button: `border-input`, white, inset highlight, `hover:bg-sidebar`), `secondary` (`bg-muted`), `ghost` (muted text, `hover:bg-muted`), `destructive` (solid red), `link`. Use `size`, not ad-hoc height or radius overrides. |
| `Input` / `Textarea` / `Select` / `NativeSelect` / `InputGroup` / `Combobox` | White, `rounded-[6px]`, `border-input`, `h-10 text-base` on phones and `md:h-8 md:text-sm`; focus is `border-primary` with a 2px `ring/25` |
| `Dialog` / `AlertDialog` | `rounded-xl`, `p-5`, a hairline border, `shadow-float`, white footer with a top hairline |
| `Sheet` / `Drawer` | White or black; phone drawers are `rounded-t-2xl` with a swipe handle |
| `Popover` / `HoverCard` / `DropdownMenu` / `ContextMenu` / `Menubar` / `Select` popup | `rounded-xl`, `p-1`, `shadow-float`; items are `rounded-[5px]`, 28px and `text-[0.8125rem]` from `md` |
| `Tabs` | A macOS segmented control: `rounded-[7px]` `bg-muted` track with a hairline, 28px from `md`; the active segment is a white `rounded-[5px]` thumb with `shadow-soft` |
| `Switch` | 40×24 on phones, 32×18 from `md` |
| `Card` | `rounded-[9px] ring-1 ring-border`, `--card-spacing` 16px, no shadow |
| `Empty` | Centred; use with `Illustration` in `EmptyMedia` |
| `Skeleton` | `skeleton-sweep`; skeletons should match the final layout |
| `Kbd` | `rounded-[4px]` Whisper chip with a hairline, 10px text |
| `Bubble` | `default` = accent (user messages, `rounded-[8px]` in the chat); `muted` / `outline` / `tinted` are white with a border |

### App components (`src/components/app`, `src/components/brand`)

| Component | Use |
| --- | --- |
| `WindowToolbar` (`window-toolbar.tsx`) | The 42px desktop toolbar every page opens with (`md` up, sticky under `--header-height`): `SidebarToggleButton` (⌘B), a `ToolbarSeparator`, the title or breadcrumbs, then `actions` and `InspectorToggleButton` (⌘J; accent-tinted while open, a green/amber dot while the chat works or waits). `toolbarButtonClass` is the 26px icon button. The editor header and the Assistant page's Chats column use the same pieces. The column toggle lives in the pane beside a column (the editor or the empty pane), not in the column's own header. |
| `PageHeader` | Every page title: `eyebrow`, `icon` (small and monochrome), `title`, `description`, `actions`; `hue` is ignored by the icon |
| `SectionHeader` (brand) / `SettingsSection` / `DangerZone` / `SettingsCard` (settings) | Section headings and setting groups. A danger zone is a white card with a red hairline. |
| `IconTile`, `StatusPill` (brand) | Tiles and status pills by tone. Tiles are Whisper (`bg-sidebar`, hairline, monochrome icon); only status tones colour the icon |
| `UserAvatar` `online`, `PresenceStatus` (`presence-status.tsx`) | Online status: a `success` dot on the avatar plus an "Online" pill (dot, `success`), else muted "Last seen 5 minutes ago". Relative times start after hydration. Teammates see it on Settings > Team unless the person turned off "Show when I'm online" (Settings > Account); admins always see it in Admin > Users. |
| `AdaptiveView`, `ViewSwitch`, `useViewMode` (`view-toggle.tsx`) | List ↔ cards per section (`localStorage` key `view:<section>`). Children style card mode with `group-data-[view=grid]/view:*`, so switching never remounts rows. |
| `ItemList` | Notes and docs rows that turn into cards inside `AdaptiveView` |
| `useDocDrag`, `DragGhost`, `dropHintClass` (`doc-drag.tsx`) | Drag docs to reorder or nest, with a mouse (after 5px) or a long press (350ms, a short buzz). Used by the Docs tree, the phone Docs rows (`DocCardList`, `src/components/docs/doc-cards.tsx`) and a doc's Sub-docs. Over a target, its first and last quarter mean before/after (a violet line, sideways for cards side by side), the middle means inside (violet ring). The title rides under the pointer; lists near an edge scroll; Escape cancels. The tree also shows "Drop here for top level". Always paired with a keyboard path. |
| `SidebarDocs` (`sidebar-docs.tsx`) | The Documents tree in the Docs column: airy rows (30px from `md`, 40px on phones, `rounded-lg`, 14px), a twistie column, indent guides under each ancestor's twistie, bare icons from `tree-icons.tsx` (a solid folder in docs blue, open while expanded, and a grey Markdown "M↓" file, from the `--tree-*` tokens; also used in Move to…). The open doc's row gets the soft `bg-primary/12` highlight and `font-semibold`. Its header is a bold "Documents" heading (`SidebarSection heading`). Folders open and close on click (Enter too); docs open. Header: New doc, New folder, Filter, Collapse all. "New folder" (header, a folder's menu, right-click on empty space) adds a folder and names it in place. The section renders `flush`, without the inset guide. Multi-select like VS Code: Ctrl/⌘-click toggles, Shift-click or Shift+arrows take a range, Space toggles, Ctrl/⌘+A takes every visible row, Esc clears; on touch, "Select" in a row's menu turns taps into toggles. Selected rows get an accent `sidebar-primary/12` fill, and a bar over the tree shows the count with Move to…, New folder with selection, Copy links and Move to Trash (undoable). Right-click or ⋯ on a selected row, Delete, and dragging a selected row all act on the whole selection; a doc inside another selected one goes along with it. |
| Folders | A folder is a doc with `isFolder`: no body, it only groups docs and folders. Its page ("Open folder page" in the tree menu, or a card) lists what's inside with New doc / New folder, Share and the access pills; it moves, trashes and shares like a doc. |
| `MoveDocDialog` (`src/components/docs/move-doc-dialog.tsx`) | "Move to…" in a doc's ⋯ and right-click menus: a searchable tree of its space plus Top level; the current parent is marked. Only the doc's author can change its parent. |
| `ConfirmDialog` | Destructive confirms: red warning tile and solid red button |
| `CreateSheet` | Note, Doc, Revision or Ask AI, plus a one-line revision add (`QuickAdd`, "call mom tomorrow 5pm"), as calm Whisper tiles (`bg-sidebar`, hairline, accent border on hover). A drawer on phones, a dialog on desktop, opened from the rail's New (⊕) or the tab bar's ⊕. |
| `SnoozeSheet` | What a reminder notification's tap opens (`/app/reminders?snooze=<row key>`): one-tap times (15 minutes, 1 hour, 3 hours, This evening, Tomorrow, Next week), a typed time ("fri 4pm"), Mark done, and Open note/doc. A drawer on phones, a dialog on desktop. The notification's own buttons stay Done and Snooze 1 hour. |
| `SidePanel` (`side-panel.tsx`) | A panel over the page: right-side `Sheet` on desktop, bottom `Drawer` on phones, with an eyebrow, a title, a 44px close and its own scroll. |
| `RemindersHome` (`src/components/reminders/reminders-home.tsx`) | Home (`/app`), Revise (`/app/reminders`) and the calendar (`/app/reminders/calendar`). A date line with a Calendar (or List) link on the right, then the header: count line, an Edit button when a category is picked, and one New revision button ("New" on phones). Then a sideways-scrolling row of filter chips: All, each category (its icon in its colour, open count), Uncategorized when it has any, and a dashed New category chip. A pick filters in place and keeps `?category=<id>` (and `?month=`), so Back and links work. Home then lists Due (overdue and today, a quiet line when nothing is) and Upcoming (everything later or undated), each with a one-line hint under its title; Reminders has All / Upcoming / Completed tabs grouped Overdue, Due today, Tomorrow, Next 7 days, Later, No date; the calendar shows `MonthCalendar`. All use `ReminderCard`s (icon tile, title, a `done/total` badge and a primary progress bar for a revision, categories, notes preview, due pill — "Overdue · 3 days ago" once two days late — schedule or repeat, a 44px complete button). A category's icon is its own (`icon`, picked in New or Edit category, from the reminder icon set; until then Work and Personal get a fitting one, others a folder). Chips list empty categories and ones with reminders, not labels used only on notes or docs. A series shows as one card, its earliest open time. All open reminders reach the browser, so chips and lists agree, by the viewer's clock. |
| `MonthCalendar` (`month-calendar.tsx`) | A card with the month's name, Today (when away from it) and 44px previous / next buttons; a Monday-first grid of whole weeks, each day a button (48px tall on phones) with its number (today on a primary circle, the picked day on a primary/10 fill) and up to three dots: the reminder's or its category's colour, `hue` without one, `destructive` when overdue, muted when done, then "+n". Days of other months are faded and open their month. Under it the picked day's `ReminderCard`s, or a "Nothing planned" empty state. Months load from the server (`?month=`); the browser sorts times into its own days. |
| Revisions | In the interface every reminder is a "revision" and the section is "Revise"; code, routes, the database and assistant tools keep the reminder names. Spaced reviews are a revision with a `spaced` repeat: "Spaced review" in the repeat picker (or `?add=revision`) starts now with the user's review intervals from Settings › Revision (`reminder_settings`; default 1, 4, 14, 30 days). Settings › Revision is one Review schedule row: a hairline preview card ("New revisions use" plus the set's name or Custom, a Today pill and a violet Day n pill per review, "6 reviews over about 5 weeks", and Edit days), then the user's sets (`reviewSets`, starting as the app's `REVIEW_PRESETS`: Exam soon, Doubling, Standard, Steady, Long-term, Lifelong) as radio-style cards in two columns from `sm` (check circle, name, reviews and span, days; the one in use gets the selected primary ring and fill), each with a ⋯ menu (Edit, Make a copy, Delete with an Undo toast), and New set. Past six sets a search box (name, or days like "30") sits above them and the list scrolls inside a `ScrollArea` (about 3½ rows from `sm`, 4½ cards on phones); no match shows a Clear search link. Edit days, New set and Edit share one dialog: days as "1, 3, 7, 21" with a live preview, and a name (optional for Edit days, to keep them as a set; up to 20 sets, a new set with a taken name replaces it, a rename can't take one). A new set starts being used; editing the set in use keeps it in use. The Repeat field lists the sets under Review intervals; the panel's `RepeatChooser` shows them as pills under Revise. With "Follow the day you revise" on, checking a review off moves the later ones by how early or late it was done, as per-time moves. |
| `ReminderPanel` (`reminder-panel.tsx`) | A `SidePanel` with views: actions (See notes, Schedule, Edit, Delete, Mark complete, the linked note or doc), schedule (a reminder's real times, All / Upcoming / Completed, a tap opens that time), edit and new (`ReminderForm variant="panel"`, with `RepeatChooser` as a sub-view), delete (series pick this / following / all; undo follows), and New or Edit category (name, icon, colour, delete with a confirm; items stay). |

## Navigation

> **Revise is hidden.** `REVISE_ENABLED` in `src/lib/features.ts` is `false`
> while Revise is on its way out. It takes Revise off the rail, tab bar, ⌘K (and ⌘⌥T), the Create sheet (tile and quick add), the editor's
> "Remind me", Settings › Revision, the Home panel's privacy foot (Trash shows
> instead) and the after-tidy reminder offer; `/app/reminders` and its calendar
> redirect to Home; Home lists Pinned (with "Show all") and Recent (no "Show all": no one
> page lists notes and docs together) notes and docs
> (`src/components/home/home-items.tsx`); no reminder notifications are sent;
> and the assistant and MCP get no reminder tools or instructions. The data and
> code stay. The reminder rows in this doc describe Revise when it's shown.

**Desktop (`md` and up)** — one window, left to right:

- **Icon rail** (`app-rail.tsx`): 64px (`--rail-width`), Whisper, fixed at
  the left edge, always there. Top: the app logo (`LogoMark`, a link to Home),
  then the space switcher (`OrgSwitcher rail`: just
  the space's initial in a soft 8px-rounded square, a light indigo tint for a
  team and neutral for Personal, with no text under it; its name shows on
  hover; shown at once, without waiting for the team list; its menu opens to
  the right), Search (⌘K) and New (an indigo ⊕, the Create sheet). Then the
  places you work in (`railItems`): Home, Notes, Docs, Assistant (Revise too
  when enabled, with its due count). Foot: Trash, Admin (admins only),
  Settings (⌘,) and the account (`UserMenu variant="rail"`). Icons are bare
  40px buttons: grey at rest; the current section's glyph takes its hue with
  a 3px bar on the rail's left edge. Every icon names itself (and its
  shortcut) in a tooltip to its right.
- **Second column**, only where a section needs one (`secondColumnOf` in
  `nav-config.ts`); ⌘B or the toolbar's column button folds it (one state for
  both). Home, Assistant, Library pages and Settings have the rail alone, and
  there ⌘B does nothing (`AppSidebarProvider` turns the shortcut off).
  - **Docs column** (`app-sidebar.tsx`, the `Sidebar` primitive on white,
    280px by default, dragged between 220 and 420px and kept in
    `sidebar_width`): a 42px header ("Docs", New doc), then quiet filters
    under a hairline, All · Pinned · Shared (the current one underlined in
    indigo) with **# Tags** (a link to the Tags page) at the end. All shows
    **Open** (the docs open as tabs) and the **Documents** tree; Pinned and
    Shared list those docs.
  - **Notes list** (`notes-shell.tsx`): 280px, always a list (no grid),
    pinned notes first. Header: "Notes", the count and a bare indigo + (new
    note). Under it: the filter field, categories, # (Tags) and sort.

  Column rows use `sidebarRowClass` (`sidebar-styles.ts`): 30px from `md`
  (40px on phones), `rounded-lg`, 14px text, 16px bare glyphs,
  `bg-sidebar-hover` on hover and the soft `bg-primary/12` highlight (with
  `font-semibold`) for the current page. Group headings use
  `sidebarGroupLabelClass` (bold, foreground). Settings and Admin draw their
  own sidebar instead.

  Pinned, Shared with me and Tags are not in the rail: they're filters in
  the Docs column (and the notes list groups pinned notes first). Their pages
  (`/app/v1/starred`, `/app/v1/shared`, `/app/v1/tags`) stay for "Show all",
  links and ⌘K. Every link to them, and to Trash, uses the items in
  `nav-config.ts` (`pinnedItem`, `sharedItem`, `tagsItem`, `trashItem`).
- **The page**, under its 42px `WindowToolbar`. Notes is three panes: rail,
  the notes list, then the editor.
  - The Docs page (`/app/docs`) has no list or grid on desktop: the tree in
    the Docs column is how you find a doc, so the page shows a short "Pick a
    doc, or start one" prompt with New doc and New folder.
- **Assistant inspector** (`assistant-panel.tsx`): docked on the right from
  `xl` (capped at 38% of the window); below `xl` it floats over the page's
  right edge with `shadow-float`, so narrow windows keep the page usable. Full
  height, Whisper, 340px by default (280–520px, dragged from its left edge,
  double-click resets, kept in `inspector_width` via
  `src/lib/inspector-width.ts`). Opened by the toolbar's right-panel button,
  ⌘J, or anything that opens the chat; Esc or × closes it and focus returns to
  the toggle. Its 42px header has the title and status, Recent chats, New
  chat, Open as page and close. There is no floating launcher on desktop.
- There's no top bar on desktop; pages draw their own toolbar.

**Phones**

- **Top bar** (`app-header.tsx`): the logo (home) and the space switcher on the left
  (`OrgSwitcher sidebar`: initial, name, chevron), then Search and the
  account menu (Account, Settings, Trash, Admin for admins, dark mode, sign
  out). Pages name themselves below it with a big title.
- **Tab bar** (`bottom-nav.tsx`): Home · Notes · **⊕** · Docs · Assistant,
  the same places as the rail. There is no More tab. Bare icons on
  `bg-background` with a hairline; the current tab's glyph and label take its
  section hue. The centre Create button is a bare indigo ⊕ (the Create
  sheet). While Revise is on, Home is Revise, and Revise also gets its own
  tab after Home (with the due count) as it does on the rail.
  - Assistant opens the chat as a drawer over the current page (`MobileDrawer`
    in `assistant-panel.tsx`); "Open as page" in its header goes to
    `/app/v1/assistant`. In an open note or doc a round accent launcher also
    opens it.
- **Docs drill into folders** instead of a tree: the Docs page shows
  Pinned · Shared · # Tags as links under its title (the Docs column's
  filters), then lists the top level as open rows (folders say what's inside), a folder's page lists its
  children with the path above, and a doc opens full screen. Row menus (⋯ or
  a long press) move, rename and trash.
- An open note or doc goes full-screen with its own bars.

**Settings** is one hub at `/app/v1/settings`, laid out like macOS System
Settings (`SettingsShell` in `settings-nav.tsx`): on desktop, beside the rail,
a 208px Whisper sidebar ("Settings" and the pages below, the current one
softly highlighted), then
the page under a 42px toolbar with Back (to the last page outside Settings and Admin, its query included, kept in memory by `last-app-path.ts` via `RememberAppPath`, else Notes) and
the page's name; settings sit in grouped inset cards (`SettingsCard`, Whisper
on the white/black page). Phones get the area's name and a row of tabs above
the page instead. ⌘, opens it from anywhere (not while typing). Pages:

| Tab | Path |
| --- | --- |
| General (Appearance, App, Revision, Your data) | `/app/v1/settings` |
| Account | `/app/v1/settings/account` |
| AI | `/app/v1/settings/ai` |
| Team | `/app/v1/settings/team` |
| Backup | `/app/v1/settings/backup` |

**Admin** is its own area at `/app/v1/admin` (`src/app/app/v1/admin/layout.tsx`),
apart from personal Settings and only for users with the app-wide `admin`
role. The layout checks the role, so the tabs and pages 404 for everyone else.
It's reached from the rail's Admin icon, the account menu and ⌘K, and has the same System Settings window as
Settings (`AdminShell` in `settings-nav.tsx`):

| Tab | Path |
| --- | --- |
| Users | `/app/v1/admin` |
| Server AI | `/app/v1/admin/ai` |
| Backups | `/app/v1/admin/backups` |

Admin › Backups links to Bull Board at `/api/admin/queues`, which opens in a
new tab with its own UI (not the design system) and 404s for non-admins.

The old `/app/v1/profile`, `/app/v1/ai`, `/app/v1/organization` and
`/app/v1/settings/admin(/ai)` URLs redirect permanently (`next.config.ts`).

The new interface grows at `/app` (Home), `/app/reminders`, `/app/notes` and
`/app/docs`; the rest of the app still lives under `/app/v1`, and
`src/app/app/layout.tsx` gives both the same shell, so moving between them
keeps the assistant, the rail and the columns. `/app/v1`, `/app/v1/reminders`,
`/app/v1/notes/*` and `/app/v1/docs/*` redirect to the new pages, query string
included. Any other `/app/*` URL redirects to its `/app/v1/*` page.

Navigation items, labels, icons and hues are defined once in
`src/components/app/nav-config.ts`.

## Patterns

- **Lists:** open lists (`ItemList`, the Docs page, sub-docs): rows between
  hairlines (`divide-y border-y`), no boxed frame, about 52px from `md` and
  64px on phones. A bare kind glyph in its hue, the title (`text-sm
  font-medium`, 15px on phones) with its meta on a second line (a note's
  preview, a doc's path), the age on the right and a `bg-sidebar-hover/60`
  wash on hover.
  - Grid mode is a Finder-style icon view, never cards: 2–5 columns of a big
    bare glyph (56px, folders in docs blue) with the name and meta centred
    under it, no border or fill; a soft `rounded-xl` wash on hover and the ⋯
    menu in the top corner (on hover from `md`).
  - Row actions (⋯) are always visible on touch and appear on hover only for
    `hover:hover` pointers.
- **Empty states:** illustration, a short friendly title, one sentence, and one
  clear call to action. A filter or search with no results offers a way to clear
  it.
- **Loading:** a skeleton shaped like the final layout. A spinner only inside the
  control that's working.
- **Errors:** a white card with a red hairline and an icon, saying what happened
  and the next step. Error pages use `ErrorState` with the "error" or "lost"
  illustration.
- **Destructive actions:** a confirm dialog (`ConfirmDialog`, an `AlertDialog`), red tile and solid red button. Trash
  is recoverable; "Delete forever" and "Empty trash" always confirm.
- **Sign-in options:** "Continue with Google" (`GoogleButton`) is a full-width
  outline button above the email form, split from it by an "or with email" rule
  (`AuthDivider`). Settings > Account lists connected accounts as a white card
  row with Connect / Disconnect. Both appear only when Google is configured.
- **Apps and agents:** Settings > Account lists MCP apps (plug, indigo tile) and
  Agent Auth agents (bot, violet tile) as white list rows with a Disconnect
  button and confirm dialog; the last row shows the MCP address to copy. The
  consent page (`/consent`) and the agent approval page
  (`/device/capabilities`) share the auth layout: client mark, dotted link to
  the logo, the signed-in account card, a white "It will be able to" card and
  peer Deny / Allow buttons.
- **API keys:** Settings > Account lists personal keys (key, info tile) as white
  list rows with a Revoke button and confirm dialog; the last row holds the
  "New key" button. The key itself appears once, in a dialog with a Copy
  button, straight after it's made.
- **Feedback:** toasts (`goey-toast`, mapped to tokens) for results, and for
  failures of actions whose control is gone (menus, swipes, drags). In a form,
  dialog, panel or settings row the failure shows beside the control
  (`InlineError`, or `SettingsRow`'s `error`). Inline state
  for save status; a celebratory micro-moment only for completions.
- **Editor:** see below.

## Editor

A calm white or black canvas, shared by notes and docs (`note-editor.tsx`).
The rail, the columns and the inspector are the app's own; the editor draws
everything between them.

**Doc tabs.** Every doc or folder you open joins a strip of tabs on the Docs
pages (`src/app/app/docs/layout.tsx`), right after the tab you came from, so
any number of docs stay one click apart. The open tab is a white or black
tab joined to the toolbar below; the strip is a flush 28px row of tabs on
`bg-tab-strip`, each split by a hairline, 112–176px wide, `text-[0.71875rem]`;
others are muted text with a `bg-muted` hover. Close with × (always shown on the open tab, on hover elsewhere), a
middle click, or the right-click menu (Close, Close others, Close tabs to the
right, Close all); drag a tab to reorder. Closing the open tab moves to its
right-hand neighbour, else the left, else Docs. Tabs shrink to 112px, then
the strip scrolls sideways. While it shows, the layout raises
`--header-height` by 28px so the editor's sticky bars sit under it. The strip
is kept per account in `localStorage` (`doc-tabs:<user>`, in
`device-data.ts`); `DocTabTracker` on the doc page adds the tab and keeps its
title current, and moving a doc to Trash drops its tab (`trashWithTab`, or
the assistant's `trash_doc`). After a trash, once per page load and whenever
the window comes back into view, `pruneDocTabs` asks the server
(`openableTabIds`) which tabs still open and drops the rest, so sub-docs
trashed with a folder, docs trashed elsewhere and shares taken back go too.
A tab that still leads to a 404 closes there (`DocTabGone` on the app's
not-found page).
When `localStorage` is blocked or full, the strip lives in memory for the
page instead.
Phones have no strip.

**Open docs** (`OpenDocs`, `src/components/docs/open-docs.tsx`) lists the same
tabs at the top of the Docs column ("Open", above the Documents tree), hidden
while none are open. A row opens its doc (the one showing gets
the active pill); × closes it (on hover from `md`, always on phones and on
the active row). The header shows the count, Select and Close all. Select,
or ⌘/Ctrl-click a row, swaps icons for checkboxes; Shift-click takes a range,
the header becomes "N selected" with Select all, Close and Done, and Esc
leaves. Closing goes through `useOpenDocs().close`, shared with the strip.

**Workspace** is the default layout, top to bottom:

| Piece | Component | Notes |
| --- | --- | --- |
| Doc tabs | `DocTabs` (`src/components/docs/doc-tabs.tsx`) | Docs only, `md` up, 28px, sticky above the page header; see Doc tabs above. |
| Page header | `NoteEditor` | The 42px window toolbar from `md`, sticky: sidebar toggle, breadcrumb (Notes, or space and ancestors, `text-[0.8125rem]`), `SavePill` (a quiet coloured dot and label), Pin, Focus mode, Share (docs), ⋯ Page actions, the inspector toggle. Phones get back, a two-line title and 40px icon buttons. |
| Formatting bar | `EditorToolbar variant="bar"` | `md` up, 32px, sticky under the header (`top: header + 42px`), only while the viewer can type. 24px `rounded-[5px]` buttons: block type, marks, link, lists, Insert, AI (needs a selection). State comes from `useEditorState`; arrow keys walk it. |
| Paper | `NoteEditor` | `max-w-190`. Title (the eyebrow shows on phones only), then categories, access pills (docs) or "Private note", edited time, origin. The "+" line under the body opens Insert. |
| Outline | `DocToc` | From a 1024px editor width, on notes and docs; sub-docs and a backlinks link sit under it. Hide it there, bring it back with ⋯ Contents, which opens the `DocTocSheet` drawer where the rail doesn't fit. Remembered in `editor-outline`. |
| Minimap | `DocMinimap` | Off by default, ⋯ Minimap turns it on. Remembered in `editor-minimap`. |
| Footer | `SaveLine`, `NoteEditor` | A 24px status bar from `md` (`text-[0.6875rem]`), sticky; in flow on phones. Save state (with Retry after a failure), words, read time, the Markdown source toggle. |

**Focus** is the quieter writing layout (`data-editor-layout="focus"`), from the
header's scan button, `md` up. It folds the side panel and restores it on the
way out, drops the formatting bar for `EditorToolbar variant="floating"` (AI,
bold, italic, link, Insert), and narrows the paper to `max-w-182.5` with a
larger title. It lasts only while the page is open.

**Menus.** The selection menu (`FormatMenu`), the "/" menu (`SlashMenu`) and the
Insert dialog (`InsertMenu`, every block plus search, from `insertItems`) are
`bg-popover` surfaces, never dark bars. Phones keep the keyboard bar
(`KeyboardToolbar`) and the docs action bar instead of the formatting bar.

**Code blocks** (`code-block.tsx`) use Shiki with VS Code's Dark 2026 theme
(`reui/code-block/themes/dark-2026.json`). Always dark, in both app themes and
for every language: `--code-base` `#121314` with a `#191a1b` header and
`#2a2b2c` border (the block carries `.dark`). The one container that isn't
white or black.

- The header is a compact utility row: terminal icon, language picker, wrap
  toggle, Copy. **This replaces the old window-style header** with red, amber
  and green dots on purpose: those were decoration, and the row now does a job.
  `--code-dot-*` are gone.
- Line numbers are widget decorations with the digit in a `::before`, so they
  stay beside the right line when long ones wrap and never reach the text, a
  selection or the Markdown. The gutter stays put when code scrolls sideways.
- Wrap is on by default and is a reading choice: it isn't saved with the note.
  With wrap off, long lines scroll inside the block.
- The footer shows the filename when the fence names one
  (`` ```ts title="a.ts" ``, also `filename=` or `file=`, see `code-fence.ts`),
  otherwise the language, and the line count. Filenames are never made up.

**Mermaid diagrams** (`mermaid-diagram.tsx`, `mermaid-config.ts`) are the real
Mermaid renderer in a frame that follows the app theme: white in light, black in
dark, unlike code blocks. A rounded border with a `table-hairline` top edge, a
title row (violet diagram tile, lime sparkle, the diagram's type), compact
Diagram / Source tabs, copy source, and a footer with the type and sync state.

- Colours come from `theme: "base"` and `themeVariables`, read from the tokens
  when drawing: `diagram-connector` (connectors and arrowheads), `diagram-outline`
  (node outlines), `diagram-soft` (decision nodes, edge labels, tile, active tab).
  A theme change redraws the saved source only.
- Flowcharts get a finish on top of Mermaid's layout. `flowchartCss` is sent as
  `themeCSS` for flowcharts only; Mermaid scopes it under each render's unique id
  itself, so never write `&` or an id in it (`#id #id` matches nothing).
  `polishFlowchart` (`mermaid-polish.ts`) then softens diamond corners, opens the
  arrowheads, and marks meaning: nodes nothing leads to get a violet outline,
  yes/no-style labels get green and amber chips, the node a yes leads to gets a
  green outline.
- Top-down charts without subgraphs also get balanced routes: a decision's two
  outcomes, when wired to nothing else, sit evenly either side of it; its side
  branches leave its corner and elbow down; an unlabelled return loop drops under
  both nodes and rises into the earlier one. An edge that would cross a node keeps
  Mermaid's path, and any failure falls back to Mermaid's untouched drawing.
  Other edges use the `rounded` curve. Don't style diagram internals from
  `globals.css`.
- Labels are SVG text in Geist (`htmlLabels: false`). Source too.
- The node's text stays the source of truth, in a hidden `pre`, so Markdown, undo
  and the assistant work as for code. The Source tab is a draft: nothing redraws
  while typing, Apply draws it first and only then writes it to the document
  (Ctrl/⌘+Enter too), Discard goes back. A draft that fails shows an inline error
  and the last working diagram stays. Drafts aren't saved until applied.
- The language picker and Delete sit in the Source tab. Viewers get the source
  read-only, with no Apply, Discard or Delete. A filename shows only if the fence
  names one. Wide diagrams keep at least 75% of their natural width and scroll
  inside the canvas.

**Tables** (`table-view.tsx`) sit in a frame on the base surface: a rounded
border with a `table-hairline` top edge, a title bar (icon tile with a lime
sparkle, ⋯ actions), generous cells and a footer (+ Row, + Column, size).

- Column headers use `table-accent` text at `0.8125rem` extrabold, on the base
  surface, with a short accent tick on the `table-hairline` rule. Both are CSS
  only; the header text stays as typed.
- Inline code in a body cell reads as a value badge, so badges are ordinary
  Markdown.
- The cell with the cursor gets a `table-cell-active` decoration (violet outline
  and soft fill), like selected cells. Rows get `table-hover` on hover pointers.
- Footer buttons add at the end of the table. ⋯ acts on the cursor's cell, or the
  last cell when the cursor is elsewhere. Readers see only the size.
- No merged cells, sorting or database features: tables stay Markdown.

**Other blocks.** Callouts are white or black with a hairline, a 3px left accent
in the type's colour (square on that side), a coloured icon and extrabold title
on one row, and muted body text lined up with the title. The row ends with a
copy button (the body as Markdown, or the title when there is no body; on hover
for `hover:hover` pointers, always on touch; hidden while the callout is empty)
and, when foldable, the fold chevron. Quotes have a 2px violet rule and semibold text. Inline code
is red on a neutral hairline with a 5px radius; highlights use `highlight` with a
3px radius. Block math is large and centred. Attachments, embeds,
properties and web-embed forms share a `rounded-lg` hairline card; attachments
add a quiet type line and never show a size the Markdown doesn't hold. The AI
preview sits behind a 2px violet rule, with Replace and Insert below as separate
labelled actions.

## Accessibility

- A visible focus ring on everything interactive:
  `focus-visible:ring-3 focus-visible:ring-ring/40`.
- Icon-only buttons need `aria-label` (and usually `title`). Use text labels
  wherever an icon alone would be ambiguous.
- Never signal state by colour alone: pair it with an icon, text or weight.
- Menus, dialogs, sheets and tabs come from Base UI and are keyboard-operable.
  Keep that behaviour when wrapping them.
- Decorative SVG is `aria-hidden`.
- Every app page starts with a "Skip to content" link to `#main`.
- Text fields have a `name`, `autoComplete` (`off` unless it's a sign-in field)
  and, for emails, codes, links and search, `spellCheck={false}`. Errors are
  linked with `aria-describedby`, and a failed submit moves focus to the field.
- Submit buttons stay enabled until the request starts; validate on submit.
- `autoFocus` only with a mouse or trackpad (`useFinePointer`), so phones don't
  open with the keyboard up.
- Unsaved work warns before it's lost: `useUnsavedWarning` for closing the tab,
  `useDiscardGuard` for dismissing a revision form.
- Live regions hold a short status, never a whole list.
- Tabs, filters, pages and picked days live in the URL; use
  `history.replaceState` when nothing needs fetching.
- Text contrast meets WCAG AA in both themes. `primary-foreground` flips to near
  black in dark mode for that reason.

## Adding to the system

1. Add or change tokens in `globals.css`, in both `:root` and `.dark`.
2. Put reusable UI in `src/components/ui` (primitives) or
   `src/components/app` / `brand` (product pieces). Don't add page-specific
   overrides.
3. If a feature changes, update the in-app assistant too (see `AGENTS.md`).
4. Run `pnpm lint` and `pnpm build`.
