# Light mode — electric

**Archived:** 2026-05-28  
**Code theme key:** `cream` (internal name; user-facing label: *Light mode — electric*)  
**Status:** Active preset in repo at time of archive.

Use this doc to restore or compare the light theme after experiments. Primary sources: `constants/brand.ts`, `app/(tabs)/context/WorkoutContext.tsx` (`palettes.cream`), `components/ui/atmosphere.tsx`.

---

## Design intent

- **Canvas:** Soft electric pink/red wash (`#FFF0F4` → `#FFE4EB`), not beige/cream.
- **Surfaces:** Neutral **gray glass** (white / slate rgba), not warm yellow fills.
- **Borders:** Columbia blue (“Luv Ya Blue”) — `UH_COUGAR_BLUE` `#75B2DD` at ~58–78% opacity.
- **Brand reds:** UH scarlet `#C8102E` + electric accent `#FF4D6D`.
- **Accents:** `softGold` token maps to **gray** `#E4E7EC` (not gold). `softRed` stays pink `#FFC9D8` for selective highlights.
- **Background atmosphere:** Top-right electric red orb; bottom-left Columbia blue orb; subtle scarlet speed lines.

---

## Brand tokens (`constants/brand.ts`)

| Token | Value |
|--------|--------|
| `UH_COUGAR_BLUE` | `#75B2DD` |
| `UH_SCARLET` | `#C8102E` |
| `ELECTRIC_RED` | `#FF4D6D` |
| `electricSurfaces.bg` | `#FFF0F4` |
| `electricSurfaces.bg2` | `#FFE4EB` |
| `electricSurfaces.cream` | `#FFF5F8` |
| `electricSurfaces.atmosphereWash` | `#FFF0F4` |
| `electricSurfaces.card` | `rgba(255, 255, 255, 0.84)` |
| `electricSurfaces.card2` | `rgba(248, 250, 252, 0.80)` |
| `electricSurfaces.field` | `rgba(241, 243, 247, 0.90)` |
| `electricSurfaces.field2` | `rgba(233, 236, 241, 0.86)` |
| `electricSurfaces.softRed` | `#FFC9D8` |
| `electricSurfaces.softGray` | `#E4E7EC` |
| `electricSurfaces.tabBar` | `rgba(255, 240, 245, 0.76)` |
| `brandBorders.cream.border` | `rgba(117, 178, 221, 0.58)` |
| `brandBorders.cream.border2` | `rgba(117, 178, 221, 0.78)` |

---

## App palette (`palettes.cream` in WorkoutContext)

| Token | Value |
|--------|--------|
| `red` | `#C8102E` |
| `maroon` | `#6B0F1A` |
| `gold` | `#F4C95D` (legacy; prefer `muted` for UI chrome) |
| `cougarBlue` | `#75B2DD` |
| `electric` | `#FF4D6D` |
| `bg` / `bg2` | from `electricSurfaces` |
| `card` / `card2` / `field` / `field2` | from `electricSurfaces` |
| `text` | `#1B120C` |
| `text2` | `#2A1C13` |
| `muted` | `#8A4E5C` |
| `muted2` | `#A66B78` |
| `border` / `border2` | from `brandBorders.cream` |
| `softRed` | `#FFC9D8` |
| `softGold` | `#E4E7EC` (gray; via `electricSurfaces.softGray`) |
| `shadow` | `#3A2419` (+ 20/40% variants) |

---

## Atmosphere (light)

| Element | Color / opacity |
|---------|------------------|
| Base wash | `electricSurfaces.atmosphereWash`, opacity `0.14` |
| Primary orb (top-right) | `ELECTRIC_RED`, opacity `0.18` |
| Secondary orb (bottom-left) | `UH_COUGAR_BLUE`, opacity `0.22` |
| Accent lines | `#C8102E`, opacity `0.11` |
| Horizon glow | `#C8102E`, opacity `0.05` |

---

## Tab bar (light)

- Background: `rgba(255, 240, 245, 0.76)` (+ `BlurView` tint `light`)
- Border: `theme.border` (Columbia blue)
- Active pill: `rgba(200, 16, 46, 0.12)`
- Active tint: `theme.red`; inactive: `theme.muted`

---

## Workout screen notes (this preset)

- Sets/Reps stepper cards: `theme.field2` (not `#F7D7AD`)
- Cardio timer box: `theme.field2` (not `#FFEFD2`)
- Rest timer / library panels: `theme.card2` or `theme.field2` in light mode
- Avoid reintroducing warm hex: `#F7D7AD`, `#FFEFD2`, `#FFF4E0`, etc.

---

## Quick restore checklist

1. Reset `electricSurfaces` + `brandBorders.cream` in `constants/brand.ts`.
2. Ensure `palettes.cream` pulls from `electricSurfaces` and `softGold: electricSurfaces.softGray`.
3. Confirm `Atmosphere` light orbs/wash match table above.
4. Tab bar light `backgroundColor` = `rgba(255, 240, 245, 0.76)`.
5. Grep app for hardcoded warm fills (`#F7`, `#FFEF`, `#FFF4`).

---

## Related files

- `constants/brand.ts`
- `app/(tabs)/context/WorkoutContext.tsx`
- `components/ui/atmosphere.tsx`
- `app/(tabs)/_layout.tsx`
- `app/(tabs)/workout.tsx`, `index.tsx`, `explore.tsx`, `leaderboard.tsx` (screen-level overrides)
