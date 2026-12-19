"use client";

import { motion, useReducedMotion } from "motion/react";

/**
 * Cross-section of an office building: every floor is a department, the dots are
 * employees, and the yellow square is a task being handed from floor to floor.
 * Colours use currentColor, so set the text colour on a parent (dark or light).
 */

const X0 = 150;
const WIDTH = 360;
const ROOM = 90;
const TOP = 70;
const FLOOR_H = 76;

const floors = [
    { name: "Executive", people: [1, 2], active: [2] },
    { name: "Finance", people: [0, 1, 3], active: [] as number[] },
    { name: "People", people: [0, 2], active: [0] },
    { name: "Facilities", people: [1, 3], active: [3] },
    { name: "Engineering", people: [0, 1, 2, 3], active: [1] },
];

const centerX = (room: number) => X0 + room * ROOM + ROOM / 2;
const centerY = (floor: number) => TOP + floor * FLOOR_H + FLOOR_H / 2;

/** [floor, room] stops the task visits before returning to the start. */
const route: Array<[number, number]> = [
    [0, 2],
    [2, 0],
    [4, 1],
    [3, 3],
    [1, 1],
    [0, 2],
];

// Each stop is held for one segment, then the task travels for one segment.
const xs: number[] = [];
const ys: number[] = [];
route.forEach(([floor, room], index) => {
    const x = centerX(room);
    const y = centerY(floor);
    xs.push(x);
    ys.push(y);
    if (index !== 0 && index !== route.length - 1) {
        xs.push(x);
        ys.push(y);
    }
});

export default function BuildingIllustration({ className }: { className?: string }) {
    const reduce = useReducedMotion();
    const start = { x: xs[0], y: ys[0] };

    return (
        <svg
            viewBox="0 0 560 500"
            role="img"
            aria-label="Cross-section of an office building. Each floor is a department, the dots are employees, and a task moves from floor to floor."
            className={className}
        >
            <line x1="20" y1="450" x2="540" y2="450" stroke="currentColor" strokeWidth="2" />

            {floors.map((floor, i) => {
                const top = TOP + i * FLOOR_H;
                return (
                    <motion.g
                        key={floor.name}
                        initial={reduce ? false : { opacity: 0, y: 40 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                            duration: 0.55,
                            delay: (floors.length - 1 - i) * 0.14,
                            ease: [0.22, 1, 0.36, 1],
                        }}
                    >
                        {floor.active.map((room) => (
                            <rect
                                key={`active-${room}`}
                                x={X0 + room * ROOM + 1}
                                y={top + 1}
                                width={ROOM - 2}
                                height={FLOOR_H - 2}
                                fill="var(--color-signal)"
                                fillOpacity="0.32"
                            />
                        ))}
                        <rect
                            x={X0}
                            y={top}
                            width={WIDTH}
                            height={FLOOR_H}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                        />
                        {[1, 2, 3].map((k) => (
                            <line
                                key={k}
                                x1={X0 + k * ROOM}
                                y1={top}
                                x2={X0 + k * ROOM}
                                y2={top + FLOOR_H}
                                stroke="currentColor"
                                strokeOpacity="0.35"
                            />
                        ))}
                        {floor.people.map((room) => (
                            <circle
                                key={`person-${room}`}
                                cx={centerX(room)}
                                cy={top + FLOOR_H - 18}
                                r="6"
                                fill="currentColor"
                            />
                        ))}
                        <text
                            x={X0 - 14}
                            y={top + FLOOR_H / 2 + 5}
                            textAnchor="end"
                            fontSize="16"
                            fontWeight="600"
                            fill="currentColor"
                            className="font-display"
                        >
                            {floor.name}
                        </text>
                    </motion.g>
                );
            })}

            <motion.rect
                x={X0 - 10}
                y={TOP - 10}
                width={WIDTH + 20}
                height="10"
                fill="currentColor"
                initial={reduce ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.9, duration: 0.4 }}
            />

            <motion.g
                initial={start}
                animate={reduce ? start : { x: xs, y: ys }}
                transition={
                    reduce
                        ? undefined
                        : { duration: 14, delay: 1.5, repeat: Infinity, ease: "easeInOut" }
                }
            >
                <rect
                    x="-9"
                    y="-9"
                    width="18"
                    height="18"
                    rx="2"
                    fill="var(--color-signal)"
                    stroke="currentColor"
                    strokeWidth="1.5"
                />
            </motion.g>
        </svg>
    );
}