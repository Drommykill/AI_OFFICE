import { describe, expect, it } from 'vitest';
import {
    AGENT_BLUEPRINTS,
    FURNITURE_ZONES,
} from '../../resources/js/game/config/office-config';
import { createOfficeLayoutGrid } from '../../resources/js/game/systems/office-grid';

const grid = createOfficeLayoutGrid();
const spawnTiles = AGENT_BLUEPRINTS.map((blueprint) => blueprint.spawnTile);

describe('layout M3 kantor', () => {
    it('menempatkan tujuh agent pada tile spawn blueprint', () => {
        expect(
            AGENT_BLUEPRINTS.map(({ id, spawnTile, deskTile }) => ({
                id,
                spawnTile,
                deskTile,
            })),
        ).toEqual([
            {
                id: 'manager',
                spawnTile: { col: 14, row: 7 },
                deskTile: { col: 17, row: 6 },
            },
            {
                id: 'researcher',
                spawnTile: { col: 10, row: 2 },
                deskTile: { col: 10, row: 1 },
            },
            {
                id: 'developer',
                spawnTile: { col: 22, row: 2 },
                deskTile: { col: 21, row: 1 },
            },
            {
                id: 'designer',
                spawnTile: { col: 7, row: 5 },
                deskTile: { col: 7, row: 4 },
            },
            {
                id: 'analyst',
                spawnTile: { col: 18, row: 5 },
                deskTile: { col: 18, row: 4 },
            },
            {
                id: 'qa_tester',
                spawnTile: { col: 10, row: 11 },
                deskTile: { col: 10, row: 10 },
            },
            {
                id: 'secretary',
                spawnTile: { col: 21, row: 11 },
                deskTile: { col: 21, row: 10 },
            },
        ]);
    });

    it('menjaga semua spawn tetap walkable dan unik', () => {
        for (const spawnTile of spawnTiles) {
            expect(grid.isBlocked(spawnTile)).toBe(false);
            expect(grid.getWalkableNeighbors(spawnTile).length).toBeGreaterThan(
                0,
            );
        }

        const keys = new Set(
            spawnTiles.map((tile) => `${tile.col}:${tile.row}`),
        );

        expect(keys.size).toBe(AGENT_BLUEPRINTS.length);
    });

    it('memblokir semua petak furnitur dari data zona yang sama', () => {
        for (const zone of FURNITURE_ZONES) {
            for (const tile of zone.blockedTiles) {
                expect(grid.isBlocked(tile)).toBe(true);
            }
        }
    });

    it('tidak menumpuk furnitur di tile yang sama', () => {
        const owners = new Map<string, string>();

        for (const zone of FURNITURE_ZONES) {
            for (const tile of zone.blockedTiles) {
                const key = `${tile.col}:${tile.row}`;

                expect(owners.has(key)).toBe(false);
                owners.set(key, zone.id);
            }
        }
    });
});
