// Layout check for Remotion: copy to src/motion/LayoutCheck.tsx and wrap each composition's content.
// Mark elements to check with data-check (text, logo, cards). Off unless REMOTION_LAYOUT_CHECK=1,
// then any finding fails the render with a list of problems for that frame.
//   REMOTION_LAYOUT_CHECK=1 npx remotion still <CompId> --frame=<N> out/check.png
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { AbsoluteFill, useCurrentFrame, useDelayRender, useVideoConfig } from 'remotion';

type Box = { left: number; top: number; right: number; bottom: number };

export const overlaps = (a: Box, b: Box, tol = 2) =>
  a.left < b.right - tol &&
  b.left < a.right - tol &&
  a.top < b.bottom - tol &&
  b.top < a.bottom - tol;

// Safe area insets in px from each edge.
export type Insets = { top: number; right: number; bottom: number; left: number };

export const outside = (r: Box, w: number, h: number, i: Insets) =>
  r.left < i.left || r.top < i.top || r.right > w - i.right || r.bottom > h - i.bottom;

const opacity = (el: Element): number => {
  let o = 1;

  for (let node: Element | null = el; node; node = node.parentElement) {
    o *= Number(getComputedStyle(node).opacity);
  }

  return o;
};

const label = (el: HTMLElement) =>
  `${el.dataset.check && el.dataset.check !== 'true' ? el.dataset.check : el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}"`;

// safe: a number is the inset on every edge as a share of the shorter side (0.06 = 6%).
// An object gives px per edge, for platform UI on vertical video (see references/platform-specs.md).
export const LayoutCheck = ({
  children,
  safe = 0.06,
}: {
  children: ReactNode;
  safe?: number | Insets;
}) => {
  const root = useRef<HTMLDivElement>(null);
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const safeKey = JSON.stringify(safe);

  useLayoutEffect(() => {
    if (!process.env.REMOTION_LAYOUT_CHECK || !root.current) {
      return;
    }

    const el = root.current;
    const h = delayRender(`layout check frame ${frame}`);
    let stale = false;
    // Remotion can mount the frame before its container has a size, so wait for layout.
    const measure = (tries: number): void => {
      if (stale) {
        return;
      }

      const base = el.getBoundingClientRect();
      const scale = base.width / width;

      if (!scale && tries > 0) {
        return void requestAnimationFrame(() => measure(tries - 1)); // lint-ok: QA only, never in a real render
      }

      if (!scale) {
        return cancelRender(new Error('layout check: composition has no size, cannot measure'));
      }

      const items = [...el.querySelectorAll<HTMLElement>('[data-check]')]
        .filter((n) => opacity(n) > 0.05)
        .map((n) => {
          const r = n.getBoundingClientRect();
          const box = {
            left: (r.left - base.left) / scale,
            top: (r.top - base.top) / scale,
            right: (r.right - base.left) / scale,
            bottom: (r.bottom - base.top) / scale,
          };

          return { n, box };
        })
        .filter(({ box }) => box.right > box.left && box.bottom > box.top);

      const issues: string[] = [];
      const px = Math.min(width, height) * (typeof safe === 'number' ? safe : 0);
      const inset: Insets =
        typeof safe === 'number' ? { top: px, right: px, bottom: px, left: px } : safe;

      for (const { n, box } of items) {
        if (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1) {
          issues.push(`overflow: ${label(n)} content is larger than its box`);
        }

        if (outside(box, width, height, inset)) {
          issues.push(
            `outside safe area: ${label(n)} at ${box.left.toFixed(0)},${box.top.toFixed(0)}-${box.right.toFixed(0)},${box.bottom.toFixed(0)}`,
          );
        }
      }

      for (const [i, a] of items.entries()) {
        for (const b of items.slice(i + 1)) {
          const nested = a.n.contains(b.n) || b.n.contains(a.n);

          if (!nested && overlaps(a.box, b.box)) {
            issues.push(`overlap: ${label(a.n)} and ${label(b.n)}`);
          }
        }
      }

      if (issues.length) {
        cancelRender(new Error(`layout check, frame ${frame}:\n  ${issues.join('\n  ')}`));
      }

      continueRender(h);
    };

    void (async () => {
      await document.fonts.ready;
      measure(120);
    })();

    return () => {
      stale = true;
      continueRender(h);
    };
  }, [frame, width, height, safeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return <AbsoluteFill ref={root}>{children}</AbsoluteFill>;
};
