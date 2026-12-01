// All vertical offsets are measured up from the ground in world units.
export const questPlatforms = [
  { x: 670, rise: 130 },
  { x: 1190, rise: 150 },
  { x: 2200, rise: 125 },
  { x: 3180, rise: 145 },
  { x: 4140, rise: 135 },
] as const;

export const questCoins = [
  ...Array.from({ length: 28 }, (_, id) => ({
    id,
    x: 470 + id * 150,
    rise: 55 + (id % 3 === 1 ? 45 : 0),
  })),
  ...[questPlatforms[0], questPlatforms[2], questPlatforms[4]].flatMap(
    (platform, index) =>
      [-180, -120, -60].map((offset, step) => ({
        id: 28 + index * 3 + step,
        x: platform.x + offset,
        rise: 65 + step * 45,
      })),
  ),
];
