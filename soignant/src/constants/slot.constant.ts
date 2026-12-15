export const SLOT_DURATIONS = [
  15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360, 420, 480,
] as const

export const SLOT_DURATION_OPTIONS = SLOT_DURATIONS.map((d) => ({
  value: d,
  label: `${d} minutes`,
}))
