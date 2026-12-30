export const TILE_SIZE = 16;
export const MAP_COLS = 32;
export const MAP_ROWS = 20;

export const WORLD_WIDTH = TILE_SIZE * MAP_COLS;
export const WORLD_HEIGHT = TILE_SIZE * MAP_ROWS;

export const OFFICE_PALETTE = {
    woodFloor: 0xb98b5e,
    wall: 0x2e3047,
    paperCream: 0xf2e8cf,
    plantGreen: 0x4f8a5b,
    screenBlue: 0x5aa9e6,
    highlightGold: 0xf4c95d,
    accentRed: 0xd1495b,
    loungeRug: 0xd8c3a5,
    meetingCarpet: 0x4a6b82,
} as const;

export type AgentRole =
    | 'manager'
    | 'researcher'
    | 'developer'
    | 'designer'
    | 'analyst'
    | 'qa_tester'
    | 'secretary';

export type AgentStatus =
    'idle' | 'walking' | 'working' | 'communicating' | 'waiting';

export interface GridPosition {
    col: number;
    row: number;
}

export interface AgentBlueprint {
    id: AgentRole;
    displayName: string;
    roleTitle: string;
    accentHex: string;
    spawnTile: GridPosition;
    deskTile: GridPosition;
    summary: string;
    currentTaskHint: string;
}

export interface AgentInspection {
    id: string;
    displayName: string;
    role: AgentRole;
    roleTitle: string;
    accentHex: string;
    status: AgentStatus;
    summary: string;
    currentTaskHint: string;
}

export const AGENT_BLUEPRINTS: readonly AgentBlueprint[] = [
    {
        id: 'manager',
        displayName: 'Atlas',
        roleTitle: 'Manager',
        accentHex: '#f4c95d',
        spawnTile: { col: 14, row: 7 },
        deskTile: { col: 17, row: 6 },
        summary:
            'Menyusun prioritas sprint, review scope, dan memimpin standup.',
        currentTaskHint: 'Merapikan prioritas sprint.',
    },
    {
        id: 'researcher',
        displayName: 'Nova',
        roleTitle: 'Researcher',
        accentHex: '#5aa9e6',
        spawnTile: { col: 10, row: 2 },
        deskTile: { col: 10, row: 1 },
        summary:
            'Riset dokumen, referensi arsitektur, dan perbandingan library.',
        currentTaskHint: 'Mencari referensi arsitektur.',
    },
    {
        id: 'developer',
        displayName: 'Cipher',
        roleTitle: 'Developer',
        accentHex: '#4f8a5b',
        spawnTile: { col: 22, row: 2 },
        deskTile: { col: 21, row: 1 },
        summary: 'Implementasi fitur, refactoring, dan integrasi state.',
        currentTaskHint: 'Mengecek integrasi fitur.',
    },
    {
        id: 'designer',
        displayName: 'Pixel',
        roleTitle: 'Designer',
        accentHex: '#e07a5f',
        spawnTile: { col: 7, row: 5 },
        deskTile: { col: 7, row: 4 },
        summary: 'Layout UI, pixel art, serta konsistensi palet dan tipografi.',
        currentTaskHint: 'Menjaga konsistensi layout.',
    },
    {
        id: 'analyst',
        displayName: 'Ledger',
        roleTitle: 'Analyst',
        accentHex: '#3d5a80',
        spawnTile: { col: 18, row: 5 },
        deskTile: { col: 18, row: 4 },
        summary: 'Analisis metrik, funnel, dan validasi anomali data.',
        currentTaskHint: 'Memvalidasi metrik.',
    },
    {
        id: 'qa_tester',
        displayName: 'Sentinel',
        roleTitle: 'QA Tester',
        accentHex: '#d1495b',
        spawnTile: { col: 10, row: 11 },
        deskTile: { col: 10, row: 10 },
        summary: 'Uji regresi, edge case, verifikasi bug, dan build.',
        currentTaskHint: 'Menjalankan uji regresi.',
    },
    {
        id: 'secretary',
        displayName: 'Grace',
        roleTitle: 'Secretary',
        accentHex: '#9b5de5',
        spawnTile: { col: 21, row: 11 },
        deskTile: { col: 21, row: 10 },
        summary: 'Catatan rapat, jadwal, dan koordinasi lintas tim.',
        currentTaskHint: 'Merapikan agenda rapat.',
    },
] as const;

export type FurnitureKind =
    'workstation' | 'meeting-table' | 'pantry-counter' | 'plant';

export interface FurnitureZone {
    id: string;
    kind: FurnitureKind;
    tile: GridPosition;
    blockedTiles: readonly GridPosition[];
    agentRole?: AgentRole;
}

const plantTiles: readonly GridPosition[] = [
    { col: 3, row: 1 },
    { col: 27, row: 1 },
    { col: 28, row: 4 },
    { col: 3, row: 6 },
    { col: 27, row: 6 },
    { col: 3, row: 10 },
    { col: 28, row: 10 },
    { col: 12, row: 14 },
    { col: 20, row: 14 },
    { col: 24, row: 14 },
    { col: 3, row: 18 },
    { col: 28, row: 18 },
];

export const FURNITURE_ZONES: readonly FurnitureZone[] = [
    ...AGENT_BLUEPRINTS.map((blueprint) => ({
        id: `desk-${blueprint.id}`,
        kind: 'workstation' as const,
        tile: blueprint.deskTile,
        agentRole: blueprint.id,
        blockedTiles: [
            blueprint.deskTile,
            { col: blueprint.deskTile.col + 1, row: blueprint.deskTile.row },
        ],
    })),
    {
        id: 'meeting-table',
        kind: 'meeting-table',
        tile: { col: 17, row: 7 },
        blockedTiles: [
            ...Array.from({ length: 6 }, (_, index) => ({
                col: 17 + index,
                row: 7,
            })),
            { col: 17, row: 8 },
            { col: 22, row: 8 },
            ...Array.from({ length: 6 }, (_, index) => ({
                col: 17 + index,
                row: 9,
            })),
        ],
    },
    {
        id: 'pantry-counter',
        kind: 'pantry-counter',
        tile: { col: 3, row: 14 },
        blockedTiles: [
            ...Array.from({ length: 4 }, (_, index) => ({
                col: 3 + index,
                row: 14,
            })),
            { col: 3, row: 15 },
            { col: 6, row: 15 },
        ],
    },
    ...plantTiles.map((tile, index) => ({
        id: `plant-${index + 1}`,
        kind: 'plant' as const,
        tile,
        blockedTiles: [tile],
    })),
];

export interface OfficeFloorZone {
    id: string;
    label: string;
    tile: GridPosition;
    width: number;
    height: number;
    color: number;
    alpha: number;
}

export const OFFICE_FLOOR_ZONES: readonly OfficeFloorZone[] = [
    {
        id: 'research-development',
        label: 'RESEARCH / DEV',
        tile: { col: 4, row: 2 },
        width: 23,
        height: 2,
        color: OFFICE_PALETTE.loungeRug,
        alpha: 0.18,
    },
    {
        id: 'meeting',
        label: 'MEETING',
        tile: { col: 15, row: 5 },
        width: 9,
        height: 5,
        color: OFFICE_PALETTE.meetingCarpet,
        alpha: 0.28,
    },
    {
        id: 'qa-operations',
        label: 'QA / OPS',
        tile: { col: 2, row: 9 },
        width: 12,
        height: 4,
        color: OFFICE_PALETTE.loungeRug,
        alpha: 0.18,
    },
    {
        id: 'pantry-lounge',
        label: 'PANTRY / LOUNGE',
        tile: { col: 2, row: 14 },
        width: 9,
        height: 4,
        color: OFFICE_PALETTE.loungeRug,
        alpha: 0.28,
    },
];
