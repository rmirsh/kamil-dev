# ASCII Dissolve Theme Transition — Design

**Date:** 2026-12-05  
**Revision:** 2 — adds moderate interface fragmentation  
**Status:** Approved design, awaiting written-spec review

## Summary

Add a signature full-viewport animation to the existing theme button. The selected direction is **ASCII Dissolve with moderate fragmentation**: the old interface gently blurs and fades away, selected code lines and headings visibly break into ASCII glyphs, short panel-edge fragments join the effect, and the new theme assembles underneath.

The implementation will use a temporary inert snapshot of `.ide-wrap` and the Web Animations API. It will not use the native View Transitions API for this effect: its snapshot overlay sits above ordinary page content, which prevents reliable DOM-based glyph fragmentation without substantially more complex named-snapshot choreography.

No Starwind, canvas, WebGL, or third-party animation dependency will be added.

## Goals

- Make dark/light switching feel distinctive and consistent with the site's IDE/ASCII identity.
- Cover the entire viewport, including the tab bar, code panel, content panel, and status bar.
- Show visible but controlled destruction of selected text and panel edges, not merely decorative particles.
- Preserve the current theme behavior: `html[data-theme]`, the `theme` localStorage key, button labels, and `aria-pressed` state.
- Leave normal Astro `ClientRouter` transitions visually and technically unchanged.
- Provide instant, fully functional switching when animation is unavailable or unwanted.
- Leave no temporary DOM nodes, duplicate IDs, inline animation styles, attributes, or active animations after completion or cancellation.

## Non-goals

- No IDE Scan effect in production.
- No theme-system redesign or additional theme options.
- No Starwind installation or animation library.
- No canvas, WebGL, or persistent particle background.
- No destruction of actual content, layout, focus order, or interactive state.
- No fragmentation of every text node; the effect deliberately uses a bounded sample.
- No changes to language switching or unrelated visual styling.
- No production changes to the interactive comparison prototype.

## Current Integration Points

- `src/components/TabBar.astro` renders `#theme-btn` and initializes settings on `astro:page-load`; cleanup runs on `astro:before-swap`.
- `src/scripts/settings.ts` reads and writes the `theme` key, changes `document.documentElement.dataset.theme`, and synchronizes the theme button.
- `src/layouts/IdeLayout.astro` applies the saved theme before first paint, renders `.ide-wrap`, and registers `ClientRouter`.
- `src/styles/global.css` defines both palettes, reduced-motion rules, and existing root view-transition animations for Astro navigation.
- `src/lib/code-panel.ts` renders selectable `[data-code-line]` rows with `.code-content` text.
- Content pages provide stable text candidates including `.display-text`, `.about-role`, `.section-label`, `.writing-title`, `.case-title`, and `.post-title`.

## Visual Behavior

### Base theme dissolve

- Duration: approximately **520 ms**.
- The old-theme snapshot fades from opacity `1` to `0` and blurs from `0` to `5px`; maximum scale is `1.006`.
- The actual new-theme interface underneath fades from approximately `0.55` to `1` and unblurs from `2.5px` to `0`.
- The layout remains spatially stable: no viewport scrolling or layout translation is introduced.

### Text and panel fragmentation

- Exactly **96** glyph elements are created per animated run, including text-derived, panel-edge, and ambient glyphs.
- Glyph set: `/`, `-`, `*`, `+`, `=`, `\`.
- Up to **12 visible text sources** are sampled: at most 8 code lines and at most 4 content headings/labels.
- Text candidates are restricted to visible, non-hidden elements matching existing stable selectors. Hidden language variants and zero-area elements are excluded.
- Selected source text in the old snapshot fades and shifts by **8–20 px** while glyph clusters appear at its captured bounds. It does not move in the real document.
- Short glyph clusters are placed along captured edges of `[data-code-panel]` and `[data-ascii-panel]` to suggest small breaks in the panel chrome. Entire panels do not move or collapse.
- Remaining glyph slots become restrained ambient particles, so sparse pages still produce the same overall density.
- Glyph clusters disperse and then converge while fading out. Maximum individual translation is **20 px** for source-linked fragments and **48 px** for ambient glyphs.
- Target total duration is approximately **740 ms**, with a hard upper bound of **800 ms** including per-glyph variation.
- Selected matching text in the real new-theme interface may unblur and settle from a restrained opacity/transform offset; its layout box never changes.
- The overlay is `position: fixed`, covers the viewport, has `pointer-events: none`, and is `aria-hidden="true"`.
- Glyph colors come from existing theme CSS variables.

### Theme button

- The real button icon performs a single half-turn with restrained scale emphasis.
- Its icon, accessible label, and `aria-pressed` value reflect the new theme as soon as the theme mutation is applied.
- The button gets `aria-disabled="true"` while its transition is active but remains focusable. The pending-transition guard rejects repeated clicks.
- After completion, failure, or cancellation, `aria-disabled` is removed whenever the button remains in the active document.

## Architecture

### `src/scripts/theme-transition.ts`

Add a focused controller with this conceptual interface:

```ts
type Theme = 'dark' | 'light';

interface ThemeTransitionController {
  run(nextTheme: Theme, applyTheme: () => void): Promise<void>;
  cancel(): void;
}

function createThemeTransitionController(doc: Document): ThemeTransitionController;
```

Responsibilities:

1. Detect `prefers-reduced-motion: reduce` and Web Animations API support for each run.
2. On the instant path, call `applyTheme()` synchronously and resolve without creating artifacts.
3. Before mutation, locate `.ide-wrap`, capture the old theme, required geometry, visible text sources, panel bounds, scroll positions, and computed theme colors.
4. Clone `.ide-wrap` into one fixed, inert old-theme snapshot. Remove all IDs and interactive data hooks from the clone, set `aria-hidden="true"`, and disable pointer interaction.
5. Preserve the old palette on the clone by copying the computed theme custom properties. Add any scoped old-theme syntax-color rules needed for Shiki content; do not leave syntax colors dependent on the mutated root theme.
6. Preserve source scroll positions in corresponding clone regions so the old image aligns exactly with the live interface.
7. Set the temporary root attribute `data-theme-transition="ascii"`, append the aligned snapshot, invoke `applyTheme()` once, and animate the real new-theme interface underneath.
8. Create the fixed glyph overlay above both interfaces from the captured geometry. Geometry is measured once before animation, never repeatedly in the glyph loop.
9. Track whether `applyTheme()` ran, the current run identity, and every Web Animations object.
10. Resolve `run()` only after animation cleanup. Cancellation and expected animation rejection resolve quietly without unhandled promise rejections.
11. Make `cancel()` invalidate the active run, cancel all tracked animations, and synchronously remove temporary state.
12. If setup fails before `applyTheme()` ran, invoke it once on the instant path. If failure happens after mutation, preserve the new theme.
13. Use one `finally` cleanup path for success, failure, and cancellation.

The controller owns animation state only. It does not read or write localStorage and does not independently choose or mutate the theme.

### Snapshot isolation

The temporary snapshot is visual only:

- It is `position: fixed`, aligned to the source `.ide-wrap` bounds, and sized to the current viewport.
- It has no IDs, event listeners, focusable descendants, or interactive data attributes.
- It is excluded from accessibility and pointer interaction.
- Its internal text and ASCII layers are static; no background scripts are initialized inside it.
- It is appended after the real interface, animated above it, and removed no later than the 800 ms effect deadline.
- The real interface remains in the normal document flow throughout the transition.

### `src/scripts/settings.ts`

Keep settings as the single owner of theme state:

1. Create one transition controller per `initSettings()` call.
2. Extract the existing root mutation, storage write, and `sync()` sequence into `applyTheme(next)`, shared by instant and animated switching.
3. On theme-button click, derive `next`, guard against an active transition, set `aria-disabled="true"`, and call `controller.run(next, () => applyTheme(next))`.
4. In `finally`, clear the pending flag and remove `aria-disabled` if that button is still connected.
5. Extend the cleanup returned by `initSettings()` to call `controller.cancel()` in addition to aborting event listeners.

Language-switch behavior remains unchanged.

### `src/styles/global.css`

Add only theme-effect styles:

- fixed old-snapshot positioning and stacking;
- fixed glyph overlay and glyph appearance;
- temporary root-state rules scoped by `html[data-theme-transition='ascii']`;
- old-theme snapshot palette/syntax overrides where computed custom properties alone are insufficient;
- reduced-motion suppression for all temporary effect elements.

Do not change the existing `::view-transition-old(root)` or `::view-transition-new(root)` rules. They remain dedicated to Astro navigation.

## Data and Timing Flow

1. User activates `#theme-btn`.
2. `settings.ts` computes the opposite theme and acquires the pending-transition guard.
3. The controller checks motion preferences and Web Animations API support.
4. On the instant path, `applyTheme()` updates the root, localStorage, icon, and accessibility state immediately.
5. On the animated path, the controller captures old-theme colors and geometry, creates the aligned inert snapshot, and marks the root with `data-theme-transition="ascii"`.
6. `applyTheme()` performs the normal state update exactly once.
7. The old snapshot dissolves above the actual new interface. Selected old text fragments and panel-edge clusters break into glyphs; matching new-theme text settles underneath.
8. After every tracked animation finishes, the controller removes the snapshot and overlay, cancels completed animation objects, clears temporary inline styles, and removes the root transition attribute.
9. `settings.ts` releases the pending guard and removes `aria-disabled` from the button.

If localStorage is unavailable, the current page still changes theme and no storage exception escapes.

## Astro Navigation and Cancellation

`astro:before-swap` already invokes settings cleanup. That cleanup must synchronously remove theme-transition artifacts from the outgoing document and cancel tracked animations. Navigation during a transition must not:

- leave the new page's theme button marked `aria-disabled="true"`;
- reattach snapshots or particles after the new page loads;
- change ordinary Astro root transition rules;
- allow an old run's completion callback to mutate a subsequent document;
- leave duplicate IDs or event hooks anywhere in the new document.

Repeated `setup()` calls after `astro:page-load` must not create duplicate listeners or controllers that outlive cleanup.

## Reduced Motion and Fallback

The theme changes instantly, without a snapshot, glyph creation, blur, or icon rotation, when either condition holds:

- `window.matchMedia('(prefers-reduced-motion: reduce)').matches` is true;
- the required Web Animations API is unavailable.

The instant path still performs the complete state update and storage write. If animated setup fails before mutation, the controller invokes `applyTheme()` once as fallback. If it fails after mutation, cleanup runs and the new theme remains applied; the controller never rolls back the user's choice.

A missing `.ide-wrap` also uses the instant path rather than throwing.

## Performance and Accessibility Constraints

- At most one old-interface snapshot, one overlay, and 96 glyph elements exist per run.
- At most 12 source elements are measured for text fragmentation.
- No animation runs indefinitely; total effect time never exceeds 800 ms under normal completion.
- No layout-dependent reads occur inside per-glyph animation callbacks.
- Only transform and opacity are animated for glyphs; blur is restricted to the short base dissolve and selected text.
- The temporary layers cannot intercept pointer, keyboard, or screen-reader interaction.
- Focus remains on the real theme button unless normal Astro navigation moves it.
- No network requests or additional runtime dependencies are introduced.

## Testing

### Unit / integration tests

Use existing project test conventions and mocked browser APIs:

1. Reduced-motion path applies the requested theme and resolves without artifacts.
2. Missing Web Animations API and missing `.ide-wrap` each use the instant path.
3. Animated path invokes theme mutation exactly once and creates exactly 96 glyphs.
4. Text-source selection excludes hidden language variants, zero-area elements, and sources above the per-panel limits.
5. Sparse content fills unused glyph slots with ambient particles.
6. The snapshot contains no IDs, interactive data hooks, focusable descendants, or accessible content.
7. Old-theme computed colors and scroll positions are preserved on the snapshot.
8. Successful completion removes all artifacts and temporary state.
9. A second click while pending does not start another transition or change the theme again; the real button retains focus and exposes `aria-disabled="true"` until completion.
10. Failure before mutation applies the theme exactly once through instant fallback.
11. Completion and expected rejection produce no unhandled promise rejections.
12. `cancel()` removes artifacts and prevents delayed callbacks from adding new artifacts.
13. Settings cleanup aborts listeners and cancels the controller.
14. Existing localStorage failure handling and accessibility-state synchronization still pass.

### Browser tests

1. Toggle dark → light and light → dark; verify final root state, button state, and localStorage.
2. Verify visible fragmentation on the home page, projects page, blog index, and a blog post without horizontal scrolling or layout shifts.
3. Verify old syntax highlighting and palette remain correct in the snapshot even on Shiki-based blog content.
4. Navigate between Astro pages after toggling; verify the selected theme persists and normal navigation fades are unchanged.
5. Start a toggle and navigate during the transition; verify no stale snapshot, overlay, `aria-disabled` state, duplicate ID, or duplicate handler remains.
6. Emulate reduced motion; verify instant switching and zero glyph creation.
7. Verify instant fallback with the Web Animations API disabled.
8. Exercise narrow and wide viewports and scrolled panels; verify snapshot alignment and absence of viewport overflow.
9. Run the existing regression suite for language switching, interactive code panels, ASCII background behavior, and unrelated pages.

## Acceptance Criteria

- The effect visibly includes moderate ASCII destruction of selected code/text and panel edges, not only ambient particles.
- The interface remains readable and recognizable throughout; no actual content or layout is damaged.
- Both theme directions complete without flashes of the wrong final theme, stuck blur/opacity, or misaligned snapshots.
- Theme persistence and accessible button semantics remain intact.
- Repeated activation cannot overlap transitions.
- Reduced-motion and unsupported-browser users receive a reliable instant switch.
- Normal Astro navigation animations are unchanged.
- Completion, error, and navigation cancellation leave no temporary artifacts or duplicate hooks.
- All relevant new and existing tests pass.
