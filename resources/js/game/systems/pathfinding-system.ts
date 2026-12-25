import type { OfficeAgent } from '../entities/office-agent';
import type { MovementSystem, MovementDirection } from './movement-system';
import type { GridPosition, OfficeGrid } from './office-grid';

interface AStarNode {
    position: GridPosition;
    gCost: number;
    hCost: number;
    fCost: number;
    parent: AStarNode | null;
}

export class PathfindingSystem {
    private readonly agentPaths = new Map<string, GridPosition[]>();
    private readonly pendingDestinations = new Map<string, GridPosition>();

    public constructor(
        private readonly grid: OfficeGrid,
        private readonly movement: MovementSystem,
    ) {}

    public findPath(
        start: GridPosition,
        goal: GridPosition,
        blockedPositions: Iterable<GridPosition> = [],
    ): GridPosition[] {
        if (start.col === goal.col && start.row === goal.row) {
            return [];
        }

        if (!this.grid.isInside(goal) || this.grid.isBlocked(goal)) {
            return [];
        }

        const blockedKeys = new Set(
            Array.from(blockedPositions, (position) =>
                this.positionKey(position),
            ),
        );

        if (blockedKeys.has(this.positionKey(goal))) {
            return [];
        }

        const openNodes: AStarNode[] = [];
        const closedKeys = new Set<string>();
        const startNode: AStarNode = {
            position: { ...start },
            gCost: 0,
            hCost: this.manhattan(start, goal),
            fCost: this.manhattan(start, goal),
            parent: null,
        };

        openNodes.push(startNode);

        while (openNodes.length > 0) {
            openNodes.sort(
                (left, right) =>
                    left.fCost - right.fCost || left.hCost - right.hCost,
            );

            const current = openNodes.shift();

            if (!current) {
                break;
            }

            const currentKey = this.positionKey(current.position);

            if (closedKeys.has(currentKey)) {
                continue;
            }

            if (
                current.position.col === goal.col &&
                current.position.row === goal.row
            ) {
                return this.reconstructPath(current);
            }

            closedKeys.add(currentKey);

            for (const neighbor of this.grid.getWalkableNeighbors(
                current.position,
            )) {
                const neighborKey = this.positionKey(neighbor);

                if (
                    closedKeys.has(neighborKey) ||
                    blockedKeys.has(neighborKey)
                ) {
                    continue;
                }

                const gCost = current.gCost + 1;
                const existingNode = openNodes.find(
                    (node) => this.positionKey(node.position) === neighborKey,
                );

                if (existingNode && gCost >= existingNode.gCost) {
                    continue;
                }

                const hCost = this.manhattan(neighbor, goal);
                const neighborNode: AStarNode = {
                    position: { ...neighbor },
                    gCost,
                    hCost,
                    fCost: gCost + hCost,
                    parent: current,
                };

                if (existingNode) {
                    existingNode.gCost = neighborNode.gCost;
                    existingNode.hCost = neighborNode.hCost;
                    existingNode.fCost = neighborNode.fCost;
                    existingNode.parent = current;
                } else {
                    openNodes.push(neighborNode);
                }
            }
        }

        return [];
    }

    public setDestination(agent: OfficeAgent, goal: GridPosition): boolean {
        if (this.movement.isMoving(agent)) {
            this.pendingDestinations.set(agent.id, { ...goal });

            return true;
        }

        const occupiedPositions = this.movement.getOccupiedPositions(agent.id);
        const path = this.findPath(agent.gridPosition, goal, occupiedPositions);

        if (path.length === 0) {
            this.agentPaths.delete(agent.id);
            agent.finishWalking();

            return (
                agent.gridPosition.col === goal.col &&
                agent.gridPosition.row === goal.row
            );
        }

        this.agentPaths.set(agent.id, path);

        return true;
    }

    public cancelDestination(agent: OfficeAgent): void {
        this.agentPaths.delete(agent.id);
        this.pendingDestinations.delete(agent.id);

        if (!this.movement.isMoving(agent)) {
            agent.finishWalking();
        }
    }

    public hasDestination(agent: OfficeAgent): boolean {
        return this.agentPaths.has(agent.id);
    }

    public update(delta: number, agents: OfficeAgent[]): void {
        this.movement.update(delta, agents);

        for (const agent of agents) {
            if (this.movement.isMoving(agent)) {
                continue;
            }

            const pendingDestination = this.pendingDestinations.get(agent.id);

            if (pendingDestination) {
                this.pendingDestinations.delete(agent.id);

                const occupiedPositions = this.movement.getOccupiedPositions(
                    agent.id,
                );
                const pendingPath = this.findPath(
                    agent.gridPosition,
                    pendingDestination,
                    occupiedPositions,
                );

                if (pendingPath.length > 0) {
                    this.agentPaths.set(agent.id, pendingPath);
                } else {
                    this.agentPaths.delete(agent.id);
                    agent.finishWalking();
                }
            }

            const path = this.agentPaths.get(agent.id);

            if (!path || path.length === 0) {
                if (path) {
                    this.agentPaths.delete(agent.id);
                }

                agent.finishWalking();
                continue;
            }

            const nextPosition = path[0];

            if (this.grid.isBlocked(nextPosition)) {
                this.agentPaths.delete(agent.id);
                agent.finishWalking();
                continue;
            }

            const direction = this.getDirection(
                agent.gridPosition,
                nextPosition,
            );

            if (!direction || !this.movement.moveAgent(agent, direction)) {
                this.agentPaths.delete(agent.id);
                agent.finishWalking();
                continue;
            }

            path.shift();

            if (path.length === 0) {
                this.agentPaths.delete(agent.id);
            }
        }
    }

    private reconstructPath(endNode: AStarNode): GridPosition[] {
        const path: GridPosition[] = [];
        let current: AStarNode | null = endNode;

        while (current?.parent) {
            path.unshift({ ...current.position });
            current = current.parent;
        }

        return path;
    }

    private manhattan(start: GridPosition, goal: GridPosition): number {
        return Math.abs(start.col - goal.col) + Math.abs(start.row - goal.row);
    }

    private getDirection(
        start: GridPosition,
        goal: GridPosition,
    ): MovementDirection | null {
        if (goal.col === start.col && goal.row === start.row - 1) {
            return 'up';
        }

        if (goal.col === start.col && goal.row === start.row + 1) {
            return 'down';
        }

        if (goal.col === start.col - 1 && goal.row === start.row) {
            return 'left';
        }

        if (goal.col === start.col + 1 && goal.row === start.row) {
            return 'right';
        }

        return null;
    }

    private positionKey(position: GridPosition): string {
        return `${position.col}:${position.row}`;
    }
}
