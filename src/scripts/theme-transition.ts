// src/scripts/theme-transition.ts
import { captureThemeScene, prepareThemeScene, type PreparedScene } from './theme-transition-scene';

export type Theme = 'dark' | 'light';

export interface ThemeTransitionController {
  run(nextTheme: Theme, applyTheme: () => void): Promise<void>;
  cancel(): void;
}

interface ActiveRun {
  id: number;
  prepared: PreparedScene;
  animations: Animation[];
}

export function createThemeTransitionController(doc: Document): ThemeTransitionController {
  let active: ActiveRun | null = null;
  let sequence = 0;

  const removeArtifacts = (run: ActiveRun) => {
    run.animations.forEach(animation => {
      try { animation.cancel(); } catch { /* Already finished animations need no further work. */ }
    });
    run.prepared.snapshot.remove();
    run.prepared.overlay.remove();
  };

  const cancel = () => {
    if (!active) return;
    const run = active;
    active = null;
    sequence++;
    removeArtifacts(run);
    doc.documentElement.removeAttribute('data-theme-transition');
  };

  const run = async (nextTheme: Theme, applyTheme: () => void): Promise<void> => {
    if (active) return;
    const shell = doc.querySelector<HTMLElement>('.ide-wrap');
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!shell || reduced || typeof shell.animate !== 'function') {
      applyTheme();
      return;
    }

    const id = ++sequence;
    let prepared: PreparedScene | null = null;
    let applied = false;
    try {
      const scene = captureThemeScene(doc);
      if (!scene) {
        applied = true;
        applyTheme();
        return;
      }
      prepared = prepareThemeScene(scene, doc);
      const current: ActiveRun = { id, prepared, animations: [] };
      active = current;
      prepared.overlay.dataset.theme = nextTheme;
      doc.documentElement.dataset.themeTransition = 'ascii';
      doc.body.append(prepared.snapshot, prepared.overlay);
      applied = true;
      applyTheme();

      const track = (animation: Animation) => {
        current.animations.push(animation);
        return animation;
      };
      track(prepared.snapshot.animate([
        { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
        { opacity: 0, filter: 'blur(5px)', transform: 'scale(1.006)' },
      ], { duration: 520, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' }));
      track(scene.shell.animate([
        { opacity: 0.55, filter: 'blur(2.5px)' },
        { opacity: 1, filter: 'blur(0px)' },
      ], { duration: 520, easing: 'ease-out', fill: 'both' }));

      prepared.snapshotSources.forEach((element, index) => {
        const direction = index % 2 === 0 ? 1 : -1;
        const dx = direction * (8 + (index % 4) * 4);
        const dy = ((index % 3) - 1) * 4;
        track(element.animate([
          { opacity: 1, filter: 'blur(0px)', transform: 'translate(0, 0)' },
          { opacity: 0, filter: 'blur(2px)', transform: `translate(${dx}px, ${dy}px)` },
        ], { duration: 480, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' }));
      });
      scene.sources.forEach((element, index) => {
        const direction = index % 2 === 0 ? -1 : 1;
        track(element.animate([
          { opacity: 0.4, filter: 'blur(2px)', transform: `translate(${direction * 8}px, 0)` },
          { opacity: 1, filter: 'blur(0px)', transform: 'translate(0, 0)' },
        ], { duration: 520, easing: 'ease-out', fill: 'both' }));
      });

      const button = doc.getElementById('theme-btn');
      if (button) track(button.animate([
        { transform: 'rotate(0deg) scale(1)' },
        { transform: 'rotate(135deg) scale(1.18)', offset: 0.55 },
        { transform: 'rotate(180deg) scale(1)' },
      ], { duration: 680, easing: 'cubic-bezier(.3, .7, .2, 1)', fill: 'both' }));

      const glyphs = Array.from(prepared.overlay.querySelectorAll<HTMLElement>('.theme-transition-glyph'));
      glyphs.forEach((glyph, index) => {
        const spec = prepared!.glyphs[index];
        track(glyph.animate([
          { transform: 'translate(0, 0) rotate(0deg) scale(.55)', opacity: 0 },
          { transform: `translate(${spec.dx * 0.28}px, ${spec.dy * 0.28}px) rotate(${spec.rotation * 0.25}deg) scale(.9)`, opacity: 0.78, offset: 0.2 },
          { transform: `translate(${spec.dx}px, ${spec.dy}px) rotate(${spec.rotation}deg) scale(1.08)`, opacity: 0.9, offset: 0.52 },
          { transform: 'translate(0, 0) rotate(0deg) scale(.45)', opacity: 0 },
        ], { duration: spec.duration, delay: spec.delay, easing: 'cubic-bezier(.3, .65, .25, 1)', fill: 'both' }));
      });
      await Promise.all(current.animations.map(animation => animation.finished.catch(() => undefined)));
    } catch {
      if (!applied) {
        applied = true;
        applyTheme();
      }
    } finally {
      if (active?.id === id) {
        const current = active;
        active = null;
        removeArtifacts(current);
        doc.documentElement.removeAttribute('data-theme-transition');
      } else {
        prepared?.snapshot.remove();
        prepared?.overlay.remove();
      }
    }
  };

  return { run, cancel };
}
