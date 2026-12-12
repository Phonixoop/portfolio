"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, MotionValue } from "motion/react";

type EnterDir = "rtl" | "ltr" | "ttb" | "btt" | "flow";

type SectionSpec = {
  id: any;
  Component: any;
  enter: EnterDir;
  peekVW?: number;
  peekVH?: number;
};

function First({ children }: { children: any }) {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-emerald-950 text-4xl text-white">
      {children}
    </div>
  );
}
function Second({ children }: { children: any }) {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-yellow-950 text-4xl text-white">
      {children}
    </div>
  );
}
function Third({ children }: { children: any }) {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-red-950 text-4xl text-white">
      {children}
    </div>
  );
}

const SECTIONS: SectionSpec[] = [
  { id: 0, Component: First, enter: "rtl", peekVW: 0 },
  { id: 1, Component: Second, enter: "rtl", peekVW: 5 },
  { id: 2, Component: Third, enter: "rtl", peekVW: 5 },
];

export default function Page() {
  const N = SECTIONS.length;
  const transitions = Math.max(1, N - 1);

  const targetRef = useRef<HTMLDivElement>(null);
  const containerHeight = `${transitions * 100}vh`;

  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ["start start", "end end"],
  });

  return (
    <div
      ref={targetRef}
      className="relative"
      style={{ height: containerHeight }}
    >
      <div className="sticky top-0 h-screen overflow-hidden">
        {SECTIONS.map((section, i) => (
          <SectionLayer
            key={section.id}
            section={section}
            index={i}
            scrollYProgress={scrollYProgress}
          />
        ))}
      </div>
    </div>
  );
}

function SectionLayer({
  section,
  index,
  scrollYProgress,
}: {
  section: SectionSpec;
  index: number;
  scrollYProgress: MotionValue<number>;
}) {
  const scale = useTransform(scrollYProgress, [0, 1], [1, 0]);
  const { inX } = useSectionTransforms(section, scrollYProgress, index);
  const isPrevious = section.id === Math.max(index - 1, 0);

  return (
    <motion.div
      className="absolute inset-0 will-change-transform"
      style={{
        x: inX,
        scale: isPrevious ? scale : 1,
        zIndex: index,
      }}
    >
      <section.Component>
        <div className="flex flex-col">
          <motion.span className="ju flex"> index : {index}</motion.span>
          <motion.span>{inX}</motion.span>
        </div>
      </section.Component>
    </motion.div>
  );
}

function useSectionTransforms(
  section: SectionSpec,
  t: MotionValue<number>,
  index: number,
): { inX?: MotionValue<string>; inY?: MotionValue<string> } {
  const peekVW = section.peekVW ?? 0;
  const peekVH = section.peekVH ?? 0;

  let startX: string | null = null;
  let startY: string | null = null;

  let leftOrRight = 0;
  const distance = 100 * index;
  switch (section.enter) {
    case "rtl":
      startX = `${distance - peekVW}dvw`;
      leftOrRight = 1;
      break;
    case "ltr":
      leftOrRight = -1;
      startX = `${-distance + peekVW}dvw`;
      break;
    case "ttb":
      startY = `${-distance + peekVH}dvh`;
      break;
    case "btt":
      startY = `${distance - peekVH}dvh`;
      break;
    case "flow":
      startY = `10dvh`;
      break;
  }

  // Both transforms are created unconditionally so the hook order stays stable.
  const x = useTransform(
    t,
    [0, 1],
    [`${leftOrRight * distance - peekVW}dvw`, "0dvw"],
  );
  const y = useTransform(t, [0, 1], [startY ?? "0dvh", "0dvh"]);

  return {
    inX: startX !== null ? x : undefined,
    inY: startY !== null ? y : undefined,
  };
}

// TODO : add svg fluid to page
