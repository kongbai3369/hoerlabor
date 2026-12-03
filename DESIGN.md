# HörLabor Design System (`DESIGN.md`)

> Aesthetic Direction: **Warm Editorial Listening Studio (温润纸质精听室)**
> Inspired by German editorial typography (DIE ZEIT / Bauhaus clarity), tactile paper surfaces, and restrained design-engineering motion craft.

## 1. Anti-Patterns (Strictly Banned)
- No purple-blue / indigo AI gradients (`indigo-600`, `from-indigo-600 to-indigo-800`, cold `slate-50`).
- No pure `#000000` text or harsh 1px gray box grids with heavy black shadows.
- No emojis (`🎯`, `🏷️`, `🎧`, `🏛️`) used as UI chrome icons; use consistent fine-line `lucide-react` icons (`strokeWidth={1.75}`).
- No stiff `linear` or generic `ease-in-out` UI transitions; animate `transform` and `opacity` with custom easing curves.

## 2. Color Tokens
| Role | Hex | Usage |
| :--- | :--- | :--- |
| Canvas (Warm Paper) | `#F6F4EF` | Main reading backdrop, subtle paper grain (`opacity: 0.025`) |
| Surface (Cream) | `#FAF8F4` | Sidebars, headers, control trays |
| Surface Elevated | `#FFFFFF` | Sentence cards, modals, floating islands |
| Surface Sunken | `#EFECE5` | Segmented control wells, subtle hover fills |
| Border Hairline | `#E5E0D5` | Subtle architectural dividers |
| Border Strong | `#D6CFC2` | Input borders, double-bezel outer rims |
| Ink Primary | `#1C1917` | German sentences, headings (warm espresso charcoal) |
| Ink Secondary | `#57534E` | Chinese translations, secondary labels |
| Ink Muted | `#78716C` | Timestamps, metadata, placeholders |
| Brand Primary (Prussian Teal) | `#0F4C5C` | Primary actions, active states, progress scrubber |
| Brand Primary Hover | `#0B3B48` | Hover/pressed brand states |
| Brand Soft Tint | `#E8F1F2` | Active card wash, keyword highlight |
| Accent Warm (Ochre / Terracotta) | `#C85A32` / `#B45309` | Starred sentences, loop active, hints |
| Semantic Sage (Mastered / Audio) | `#2E6F56` | Completed tracks, native audio badge, correct cloze |
| Semantic Plum (Liaison / Phonetics) | `#6D3B6E` | Spoken German liaison breakdowns |
| Semantic Carmine (Destructive) | `#B9382C` | Errors, delete confirmation |

## 3. Typography
- **Display & Editorial Titles**: `'Newsreader', 'Noto Serif SC', Georgia, serif`
- **UI & German Reading Copy**: `'Plus Jakarta Sans', 'Noto Sans SC', system-ui, sans-serif`
- **Data, Timestamps, Dictation Cloze & Phonetics**: `'JetBrains Mono', ui-monospace, monospace`
- **Tabular Numerals**: Always apply `tabular-nums` (`font-variant-numeric: tabular-nums`) on timestamps, sentence counters, scores, playback rates, and episode numbers.
- **Reading Measure**: Center the main transcript stream within `max-w-3xl mx-auto` for optimal eye-tracking comfort on desktop.

## 4. Surfaces & Depth
- **Double-Bezel Cards**: Elevated cards use a concentric warm border + subtle outer ring + diffused ambient shadow (`0 1px 2px rgba(28, 25, 23, 0.04), 0 10px 28px -12px rgba(28, 25, 23, 0.08)`).
- **Fluid Island Navigation & Player**: Translucent frosted warm surface (`bg-[#FAF8F4]/92 backdrop-blur-md`) reserved strictly for the top switcher, floating desktop player bar, mobile mini bar, and modals.
- **Tactile Controls**: Buttons use `active:scale-[0.97]` and crisp micro-transitions.

## 5. Motion Discipline
- Primary Easing: `cubic-bezier(0.32, 0.72, 0, 1)` (`--ease-editorial`)
- Spring Easing: `cubic-bezier(0.22, 1, 0.36, 1)` (`--ease-spring`)
- Fast Micro-Interactions: `160ms`–`220ms`; Sheet/Modal Entrances: `240ms`–`300ms`.
- Respect `prefers-reduced-motion: reduce`.
