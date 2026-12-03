import type { IconNode } from "lucide-react";
import { Icon } from "lucide-react";
const iconNodes: Record<string, IconNode> = {
  arrow: [
    [
      "path",
      {
        key: "0",
        d: "M7 17 17 7M7 7h10v10",
      },
    ],
  ],
  chevron: [
    [
      "path",
      {
        key: "0",
        d: "m9 5 7 7-7 7",
      },
    ],
  ],
  check: [
    [
      "path",
      {
        key: "0",
        d: "m5 12 4 4L19 6",
      },
    ],
  ],
  shield: [
    [
      "path",
      {
        key: "0",
        d: "m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z",
      },
    ],
    [
      "path",
      {
        key: "1",
        d: "m8 12 3 3 5-6",
      },
    ],
  ],
  search: [
    [
      "circle",
      {
        key: "0",
        cx: "10.5",
        cy: "10.5",
        r: "6.5",
      },
    ],
    [
      "path",
      {
        key: "1",
        d: "m16 16 5 5",
      },
    ],
  ],
  grid: [
    [
      "rect",
      {
        key: "0",
        x: "3",
        y: "3",
        width: "7",
        height: "7",
        rx: "1",
      },
    ],
    [
      "rect",
      {
        key: "1",
        x: "14",
        y: "3",
        width: "7",
        height: "7",
        rx: "1",
      },
    ],
    [
      "rect",
      {
        key: "2",
        x: "3",
        y: "14",
        width: "7",
        height: "7",
        rx: "1",
      },
    ],
    [
      "rect",
      {
        key: "3",
        x: "14",
        y: "14",
        width: "7",
        height: "7",
        rx: "1",
      },
    ],
  ],
  list: [
    [
      "path",
      {
        key: "0",
        d: "M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01",
      },
    ],
  ],
  compare: [
    [
      "path",
      {
        key: "0",
        d: "M8 3v18M16 3v18M4 7h8M12 17h8M4 17h4M16 7h4",
      },
    ],
  ],
  wallet: [
    [
      "rect",
      {
        key: "0",
        x: "3",
        y: "5",
        width: "18",
        height: "15",
        rx: "3",
      },
    ],
    [
      "path",
      {
        key: "1",
        d: "M3 8h18M16 12h5v5h-5zM7 5V3h11v2",
      },
    ],
  ],
  activity: [
    [
      "path",
      {
        key: "0",
        d: "M2 12h5l3-8 4 16 3-8h5",
      },
    ],
  ],
  copy: [
    [
      "rect",
      {
        key: "0",
        x: "8",
        y: "8",
        width: "12",
        height: "12",
        rx: "2",
      },
    ],
    [
      "path",
      {
        key: "1",
        d: "M16 8V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h4",
      },
    ],
  ],
  refresh: [
    [
      "path",
      {
        key: "0",
        d: "M20 7a8 8 0 1 0 1 8M20 2v6h-6",
      },
    ],
  ],
  close: [
    [
      "path",
      {
        key: "0",
        d: "m6 6 12 12M6 18 18 6",
      },
    ],
  ],
  info: [
    [
      "circle",
      {
        key: "0",
        cx: "12",
        cy: "12",
        r: "9",
      },
    ],
    [
      "path",
      {
        key: "1",
        d: "M12 11v6M12 7h.01",
      },
    ],
  ],
  plus: [
    [
      "path",
      {
        key: "0",
        d: "M12 5v14M5 12h14",
      },
    ],
  ],
  minus: [
    [
      "path",
      {
        key: "0",
        d: "M5 12h14",
      },
    ],
  ],
  code: [
    [
      "path",
      {
        key: "0",
        d: "m8 7-5 5 5 5M16 7l5 5-5 5M14 3l-4 18",
      },
    ],
  ],
  link: [
    [
      "path",
      {
        key: "0",
        d: "m10 13 4-4M8 15l-2 2a3 3 0 0 1-4-4l5-5a3 3 0 0 1 4 0M13 16a3 3 0 0 0 4 0l5-5a3 3 0 0 0-4-4l-2 2",
      },
    ],
  ],
  menu: [
    [
      "path",
      {
        key: "0",
        d: "M4 6h16M4 12h16M4 18h16",
      },
    ],
  ],
  back: [
    [
      "path",
      {
        key: "0",
        d: "m14 6-6 6 6 6",
      },
    ],
  ],
  lock: [
    [
      "rect",
      {
        key: "0",
        x: "5",
        y: "10",
        width: "14",
        height: "11",
        rx: "2",
      },
    ],
    [
      "path",
      {
        key: "1",
        d: "M8 10V7a4 4 0 0 1 8 0v3",
      },
    ],
  ],
  external: [
    [
      "path",
      {
        key: "0",
        d: "M14 3h7v7M21 3l-9 9M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5",
      },
    ],
  ],
  layers: [
    [
      "path",
      {
        key: "0",
        d: "m12 3 10 6-10 6L2 9zM2 14l10 6 10-6M2 18l10 6 10-6",
      },
    ],
  ],
  globe: [
    [
      "circle",
      {
        key: "0",
        cx: "12",
        cy: "12",
        r: "9",
      },
    ],
    [
      "ellipse",
      {
        key: "1",
        cx: "12",
        cy: "12",
        rx: "4",
        ry: "9",
      },
    ],
    [
      "path",
      {
        key: "2",
        d: "M3 12h18",
      },
    ],
  ],
};
/** Approved path geometry rendered through Lucide's React SVG component. */
export function PassportIcon({ name }: { name: string }) {
  return (
    <Icon
      className="icon"
      iconNode={iconNodes[name] ?? iconNodes.shield}
      size={24}
      strokeWidth={1.5}
      aria-hidden="true"
    />
  );
}
