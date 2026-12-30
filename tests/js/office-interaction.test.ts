import { describe, expect, it, vi } from 'vitest';
import {
    AGENT_BLUEPRINTS,
    TILE_SIZE,
} from '../../resources/js/game/config/office-config';
import type { AgentStatus } from '../../resources/js/game/config/office-config';
import { OfficeAgent } from '../../resources/js/game/entities/office-agent';
import type { RestingAgentStatus } from '../../resources/js/game/entities/office-agent';
import { MovementSystem } from '../../resources/js/game/systems/movement-system';
import {
    createOfficeLayoutGrid,
    pointerHitsAgentSprite,
} from '../../resources/js/game/systems/office-grid';
import { PathfindingSystem } from '../../resources/js/game/systems/pathfinding-system';

describe('Office M3.5 pointer grid interaction', () => {
    const grid = createOfficeLayoutGrid();

    it('mengkonversi pointer lantai ke grid coordinate', () => {
        expect(
            grid.worldToGrid(14 * TILE_SIZE + 8, 11 * TILE_SIZE + 8),
        ).toEqual({
            col: 14,
            row: 11,
        });
    });

    it('menolak furniture sebagai destination', () => {
        expect(grid.isBlocked({ col: 10, row: 1 })).toBe(true);
    });

    it('menolak plant sebagai destination', () => {
        expect(grid.isBlocked({ col: 3, row: 1 })).toBe(true);
    });

    it('menolak pointer di luar area kantor', () => {
        expect(grid.isInside(grid.worldToGrid(-16, -16))).toBe(false);
        expect(grid.isBlocked(grid.worldToGrid(-16, -16))).toBe(true);
    });

    it('menerima lantai sebagai destination', () => {
        expect(grid.isInside({ col: 14, row: 11 })).toBe(true);
        expect(grid.isBlocked({ col: 14, row: 11 })).toBe(false);
    });

    it('tetap mencari rute A* Manhattan tanpa langkah diagonal', () => {
        const pathfinding = new PathfindingSystem(grid, {} as never);
        const path = pathfinding.findPath(
            { col: 4, row: 8 },
            { col: 6, row: 10 },
        );
        let previous = { col: 4, row: 8 };

        expect(path).toHaveLength(4);

        for (const current of path) {
            expect(
                Math.abs(current.col - previous.col) +
                    Math.abs(current.row - previous.row),
            ).toBe(1);
            previous = current;
        }
    });

    it('menemukan rute ke area obrolan tanpa melewati agen lain', () => {
        const grid = createOfficeLayoutGrid();
        const movement = new MovementSystem(grid);
        const pathfinding = new PathfindingSystem(grid, movement);
        const agents = AGENT_BLUEPRINTS.map((blueprint) => ({
            id: `agent-${blueprint.id}`,
            gridPosition: blueprint.spawnTile,
        }));

        for (const agent of agents) {
            movement.registerAgent(agent as never);
        }

        const researcher = agents.find((agent) => agent.id === 'agent-researcher');
        const designer = agents.find((agent) => agent.id === 'agent-designer');

        expect(researcher).toBeDefined();
        expect(designer).toBeDefined();
        expect(
            pathfinding.setDestination(researcher as never, {
                col: 15,
                row: 8,
            }),
        ).toBe(true);
        expect(
            pathfinding.setDestination(designer as never, {
                col: 24,
                row: 8,
            }),
        ).toBe(true);
    });

    it.each([
        { col: 7, row: 16 },
        { col: 15, row: 3 },
    ])('menemukan rute ke lokasi kantor yang dipilih AI: $col,$row', (goal) => {
        const pathfinding = new PathfindingSystem(grid, {} as never);

        expect(pathfinding.findPath({ col: 14, row: 7 }, goal).length).toBeGreaterThan(0);
    });

    it('pointer character tidak diperlakukan sebagai klik lantai', () => {
        const agentSprite = { kind: 'agent-sprite' };

        expect(pointerHitsAgentSprite([agentSprite], [agentSprite])).toBe(true);
        expect(pointerHitsAgentSprite([], [agentSprite])).toBe(false);
    });

    it('destination baru menunggu movement aktif selesai', () => {
        const grid = createOfficeLayoutGrid();
        let moving = true;
        let moveCalls = 0;
        const oldDestination = { col: 11, row: 11 };
        const newDestination = { col: 12, row: 11 };
        const spritePosition = { x: 10.5 * TILE_SIZE, y: 11.5 * TILE_SIZE };
        const oldDestinationWorld = grid.gridToWorld(oldDestination);
        const newDestinationWorld = grid.gridToWorld(newDestination);
        const agent = {
            id: 'agent-manager',
            gridPosition: { col: 10, row: 11 },
            status: 'walking',
            sprite: {
                x: spritePosition.x,
                y: spritePosition.y,
            },
            setPosition: (x: number, y: number) => {
                agent.sprite.x = x;
                agent.sprite.y = y;
            },
            finishWalking: () => undefined,
        };
        let updatePhase = 0;
        let oldMovementFinished = false;
        let oldMovementFinishedAtNewMove = false;
        let positionAtNewMove: { x: number; y: number } | undefined;
        const movement = {
            isMoving: () => moving,
            getOccupiedPositions: () => [],
            update: () => {
                updatePhase += 1;

                if (updatePhase === 2) {
                    moving = false;
                    oldMovementFinished = true;
                    agent.gridPosition = { ...oldDestination };
                    agent.setPosition(
                        oldDestinationWorld.x,
                        oldDestinationWorld.y,
                    );
                }
            },
            moveAgent: () => {
                moveCalls += 1;
                oldMovementFinishedAtNewMove = oldMovementFinished;
                positionAtNewMove = { ...agent.sprite };
                moving = true;

                return true;
            },
        };

        const pathfinding = new PathfindingSystem(grid, movement as never);
        const findPath = vi.spyOn(pathfinding, 'findPath');

        expect(pathfinding.setDestination(agent as never, newDestination)).toBe(
            true,
        );

        pathfinding.update(16, [agent as never]);
        expect(moving).toBe(true);
        expect(moveCalls).toBe(0);

        pathfinding.update(16, [agent as never]);
        expect(oldMovementFinishedAtNewMove).toBe(true);
        expect(moving).toBe(true);
        expect(moveCalls).toBe(1);
        expect(findPath).toHaveBeenLastCalledWith(
            oldDestination,
            newDestination,
            [],
        );
        expect(agent.gridPosition).toEqual(oldDestination);
        expect(agent.sprite).toEqual(oldDestinationWorld);
        expect(positionAtNewMove).toEqual(oldDestinationWorld);
        expect(positionAtNewMove).not.toEqual(newDestinationWorld);
    });

    it.each(['working', 'communicating', 'waiting', 'idle'] as const)(
        '%s dipulihkan setelah walking',
        (workStatus) => {
            const agent: {
                workStatus: RestingAgentStatus;
                status: AgentStatus;
            } = {
                workStatus: 'idle',
                status: 'idle',
            };

            OfficeAgent.prototype.setWorkStatus.call(agent, workStatus);
            OfficeAgent.prototype.setStatus.call(agent, 'walking');

            expect(agent.status).toBe('walking');
            expect(agent.workStatus).toBe(workStatus);

            OfficeAgent.prototype.finishWalking.call(agent);

            expect(agent.status).toBe(workStatus);
        },
    );
});
