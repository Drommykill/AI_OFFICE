import { describe, expect, it } from 'vitest';
import { AGENT_VISUAL_SPECS } from '../../resources/js/game/config/office-config';
import {
    createOfficeLayoutGrid,
    getSeatPosition,
} from '../../resources/js/game/systems/office-grid';

const grid = createOfficeLayoutGrid();
const seats = AGENT_VISUAL_SPECS.map((spec) => getSeatPosition(spec.deskTile));

describe('posisi awal agen', () => {
    it('berada tepat di bawah meja masing-masing', () => {
        AGENT_VISUAL_SPECS.forEach((spec, index) => {
            expect(seats[index]).toEqual({
                col: spec.deskTile.col,
                row: spec.deskTile.row + 1,
            });
        });
    });

    it('tidak berada di petak yang diblokir', () => {
        for (const seat of seats) {
            expect(grid.isBlocked(seat)).toBe(false);
        }
    });

    it('tidak ditempati dua agen', () => {
        const keys = new Set(seats.map((seat) => `${seat.col}:${seat.row}`));

        expect(keys.size).toBe(AGENT_VISUAL_SPECS.length);
    });

    it('punya jalan keluar', () => {
        for (const seat of seats) {
            expect(grid.getWalkableNeighbors(seat).length).toBeGreaterThan(0);
        }
    });

    it('meja tetap tidak bisa dilewati', () => {
        for (const { deskTile } of AGENT_VISUAL_SPECS) {
            expect(grid.isBlocked(deskTile)).toBe(true);
        }
    });
});
