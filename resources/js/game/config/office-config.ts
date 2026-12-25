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
} as const;

export type AgentRole =
    | 'manager'
    | 'researcher'
    | 'developer'
    | 'designer'
    | 'analyst'
    | 'qa_tester'
    | 'secretary';

export interface AgentVisualSpec {
    role: AgentRole;
    label: string;
    shirtHex: number;
    hairHex: number;
    accentHex: number;
    deskTile: { col: number; row: number };
}

export const AGENT_VISUAL_SPECS: readonly AgentVisualSpec[] = [
    {
        role: 'manager',
        label: 'Manager',
        shirtHex: 0x2e3047,
        hairHex: 0x3b2820,
        accentHex: 0xf4c95d,
        deskTile: { col: 15, row: 5 },
    },
    {
        role: 'researcher',
        label: 'Researcher',
        shirtHex: 0x5aa9e6,
        hairHex: 0x222638,
        accentHex: 0xf2e8cf,
        deskTile: { col: 7, row: 9 },
    },
    {
        role: 'developer',
        label: 'Developer',
        shirtHex: 0x4f8a5b,
        hairHex: 0x1e1f26,
        accentHex: 0xf4c95d,
        deskTile: { col: 13, row: 9 },
    },
    {
        role: 'designer',
        label: 'Designer',
        shirtHex: 0xd1495b,
        hairHex: 0x6b3e26,
        accentHex: 0xf2e8cf,
        deskTile: { col: 19, row: 9 },
    },
    {
        role: 'analyst',
        label: 'Analyst',
        shirtHex: 0x6c7a89,
        hairHex: 0x3a2e28,
        accentHex: 0x5aa9e6,
        deskTile: { col: 9, row: 14 },
    },
    {
        role: 'qa_tester',
        label: 'QA Tester',
        shirtHex: 0xe07a5f,
        hairHex: 0x2c221e,
        accentHex: 0x4f8a5b,
        deskTile: { col: 15, row: 14 },
    },
    {
        role: 'secretary',
        label: 'Secretary',
        shirtHex: 0xf2e8cf,
        hairHex: 0x4a3228,
        accentHex: 0xd1495b,
        deskTile: { col: 21, row: 14 },
    },
] as const;
