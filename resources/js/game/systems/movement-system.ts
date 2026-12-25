import type { OfficeAgent } from '../entities/office-agent';
import type { GridPosition, OfficeGrid } from './office-grid';

export type MovementDirection = 'up' | 'down' | 'left' | 'right';

interface ActiveMovement {
    targetGridPosition: GridPosition;
    targetX: number;
    targetY: number;
}

export class MovementSystem {
    private readonly activeMovements = new Map<string, ActiveMovement>();
    private readonly occupiedPositions = new Map<string, string>();

    public constructor(
        private readonly grid: OfficeGrid,
        private readonly speed = 48,
    ) {}

    public registerAgent(agent: OfficeAgent): void {
        const key = this.positionKey(agent.gridPosition);
        this.occupiedPositions.set(key, agent.id);
    }

    public unregisterAgent(agent: OfficeAgent): void {
        for (const [key, agentId] of this.occupiedPositions) {
            if (agentId === agent.id) {
                this.occupiedPositions.delete(key);
            }
        }

        this.activeMovements.delete(agent.id);
    }

    public moveAgent(
        agent: OfficeAgent,
        direction: MovementDirection,
    ): boolean {
        if (this.activeMovements.has(agent.id)) {
            return false;
        }

        const target = this.getTargetPosition(agent.gridPosition, direction);

        if (this.grid.isBlocked(target) || this.getAgentAtPosition(target)) {
            return false;
        }

        const targetWorld = this.grid.gridToWorld(target);

        this.occupiedPositions.set(this.positionKey(target), agent.id);
        this.activeMovements.set(agent.id, {
            targetGridPosition: target,
            targetX: targetWorld.x,
            targetY: targetWorld.y,
        });
        agent.setStatus('walking');

        return true;
    }

    public update(delta: number, agents: OfficeAgent[]): void {
        const distance = (this.speed * delta) / 1000;

        for (const agent of agents) {
            const movement = this.activeMovements.get(agent.id);

            if (!movement) {
                continue;
            }

            const currentX = agent.sprite.x;
            const currentY = agent.sprite.y;
            const dx = movement.targetX - currentX;
            const dy = movement.targetY - currentY;
            const remainingDistance = Math.hypot(dx, dy);

            if (remainingDistance <= distance) {
                const sourceKey = this.positionKey(agent.gridPosition);

                if (this.occupiedPositions.get(sourceKey) === agent.id) {
                    this.occupiedPositions.delete(sourceKey);
                }

                agent.setPosition(movement.targetX, movement.targetY);
                agent.gridPosition = { ...movement.targetGridPosition };
                agent.setStatus('idle');
                this.activeMovements.delete(agent.id);
                agent.advanceFrame();
                continue;
            }

            const ratio = distance / remainingDistance;
            agent.setPosition(currentX + dx * ratio, currentY + dy * ratio);
        }
    }

    public isMoving(agent: OfficeAgent): boolean {
        return this.activeMovements.has(agent.id);
    }

    public getOccupiedPositions(excludedAgentId?: string): GridPosition[] {
        const positions: GridPosition[] = [];

        for (const [key, agentId] of this.occupiedPositions) {
            if (excludedAgentId && agentId === excludedAgentId) {
                continue;
            }

            const [col, row] = key.split(':').map(Number);
            positions.push({ col, row });
        }

        return positions;
    }

    private getTargetPosition(
        position: GridPosition,
        direction: MovementDirection,
    ): GridPosition {
        switch (direction) {
            case 'up':
                return { col: position.col, row: position.row - 1 };
            case 'down':
                return { col: position.col, row: position.row + 1 };
            case 'left':
                return { col: position.col - 1, row: position.row };
            case 'right':
                return { col: position.col + 1, row: position.row };
        }
    }

    private getAgentAtPosition(position: GridPosition): string | undefined {
        return this.occupiedPositions.get(this.positionKey(position));
    }

    private positionKey(position: GridPosition): string {
        return `${position.col}:${position.row}`;
    }
}
