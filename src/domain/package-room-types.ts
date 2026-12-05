const roomOccupancies = { QDP: 4, TPL: 3, DBL: 2, SGL: 1 } as const;

type RoomCode = keyof typeof roomOccupancies;
type RoomOccupancy = (typeof roomOccupancies)[RoomCode];

const roomAliases: Readonly<Record<string, RoomCode | undefined>> = {
  QUAD: "QDP",
  TRIPLE: "TPL",
  DOUBLE: "DBL",
  SINGLE: "SGL",
};

export function canonicalRoomType(roomType: string): string {
  const normalized = roomType.trim().toUpperCase();
  return roomAliases[normalized] ?? normalized;
}

function isRoomCode(code: string): code is RoomCode {
  return Object.hasOwn(roomOccupancies, code);
}

export function formatRoomOccupancy(roomType: string): {
  label: string;
  occupancy: RoomOccupancy | undefined;
} {
  const code = canonicalRoomType(roomType);
  const occupancy = isRoomCode(code) ? roomOccupancies[code] : undefined;
  return { label: occupancy === undefined ? roomType : String(occupancy), occupancy };
}
