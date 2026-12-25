import {
    AGENT_VISUAL_SPECS,
    MAP_COLS,
    MAP_ROWS,
    TILE_SIZE,
} from '../config/office-config';

export function pointerHitsAgentSprite(
    hitObjects: readonly unknown[],
    agentSprites: readonly unknown[],
): boolean {
    return hitObjects.some((hitObject) => agentSprites.includes(hitObject));
}

export interface GridPosition {
    col: number;
    row: number;
}

export class OfficeGrid {
    private readonly blockedCells: boolean[][];

    public constructor(
        public readonly cols: number = MAP_COLS,
        public readonly rows: number = MAP_ROWS,
    ) {
        this.blockedCells = Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => false),
        );
    }

    public isInside(position: GridPosition): boolean {
        return (
            position.col >= 0 &&
            position.col < this.cols &&
            position.row >= 0 &&
            position.row < this.rows
        );
    }

    public isBlocked(position: GridPosition): boolean {
        return (
            !this.isInside(position) ||
            this.blockedCells[position.row][position.col]
        );
    }

    public setBlocked(position: GridPosition, blocked = true): void {
        if (this.isInside(position)) {
            this.blockedCells[position.row][position.col] = blocked;
        }
    }

    public worldToGrid(x: number, y: number): GridPosition {
        return {
            col: Math.floor(x / TILE_SIZE),
            row: Math.floor(y / TILE_SIZE),
        };
    }

    public gridToWorld(position: GridPosition): { x: number; y: number } {
        return {
            x: (position.col + 0.5) * TILE_SIZE,
            y: (position.row + 0.5) * TILE_SIZE,
        };
    }

    public getWalkableNeighbors(position: GridPosition): GridPosition[] {
        const candidates = [
            { col: position.col + 1, row: position.row },
            { col: position.col - 1, row: position.row },
            { col: position.col, row: position.row + 1 },
            { col: position.col, row: position.row - 1 },
        ];

        return candidates.filter(
            (candidate) =>
                this.isInside(candidate) && !this.isBlocked(candidate),
        );
    }
}

export function getSeatPosition(deskTile: GridPosition): GridPosition {
    return { col: deskTile.col, row: deskTile.row + 1 };
}

export function createOfficeLayoutGrid(): OfficeGrid {
    const grid = new OfficeGrid();

    for (let row = 0; row < grid.rows; row++) {
        for (let col = 0; col < grid.cols; col++) {
            const isPerimeterWall =
                row === 0 ||
                row === 1 ||
                row === grid.rows - 1 ||
                col === 0 ||
                col === grid.cols - 1;

            if (isPerimeterWall) {
                grid.setBlocked({ col, row });
            }
        }
    }

    const plantTiles = [
        { col: 2, row: 2 },
        { col: 29, row: 2 },
        { col: 2, row: 17 },
        { col: 29, row: 17 },
        { col: 15, row: 2 },
    ];

    for (const plant of plantTiles) {
        grid.setBlocked(plant);
    }

    for (const agent of AGENT_VISUAL_SPECS) {
        const { col, row } = agent.deskTile;

        grid.setBlocked({ col, row });
        grid.setBlocked({ col: col + 1, row });
    }

    return grid;
}
