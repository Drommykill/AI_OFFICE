import type Phaser from 'phaser';
import { TILE_SIZE } from '../config/office-config';
import type {
    AgentBlueprint,
    AgentRole,
    AgentStatus,
} from '../config/office-config';
import type { GridPosition, OfficeGrid } from '../systems/office-grid';

export type RestingAgentStatus = Exclude<AgentStatus, 'walking'>;

export interface OfficeAgentOptions {
    id: string;
    gridPosition: GridPosition;
    status?: AgentStatus;
}

export class OfficeAgent {
    public readonly id: string;
    public readonly name: string;
    public readonly role: AgentRole;
    public readonly blueprint: AgentBlueprint;
    public readonly sprite: Phaser.GameObjects.Image;
    public readonly label: Phaser.GameObjects.Text;

    public gridPosition: GridPosition;
    public status: AgentStatus;
    public workStatus: RestingAgentStatus = 'idle';
    public frameIndex: 0 | 1 = 0;

    public constructor(
        scene: Phaser.Scene,
        blueprint: AgentBlueprint,
        options: OfficeAgentOptions,
    ) {
        const x = (options.gridPosition.col + 0.5) * TILE_SIZE;
        const y = (options.gridPosition.row + 0.5) * TILE_SIZE;

        this.id = options.id;
        this.name = blueprint.displayName;
        this.role = blueprint.id;
        this.blueprint = blueprint;
        this.gridPosition = options.gridPosition;
        this.status = options.status ?? 'idle';
        this.workStatus = this.status === 'walking' ? 'idle' : this.status;

        this.sprite = scene.add
            .image(x, y, `agent_${blueprint.id}_0`)
            .setOrigin(0.5, 0.65);

        this.label = scene.add
            .text(x, y + 11, blueprint.roleTitle, {
                fontFamily: 'monospace',
                fontSize: '7px',
                color: '#f2e8cf',
                backgroundColor: '#2e3047',
                padding: { x: 2, y: 1 },
            })
            .setOrigin(0.5, 0);
    }

    public setPosition(x: number, y: number): void {
        this.sprite.setPosition(x, y);
        this.label.setPosition(x, y + 11);
    }

    public setGridPosition(position: GridPosition, grid: OfficeGrid): void {
        const worldPosition = grid.gridToWorld(position);
        this.gridPosition = { ...position };
        this.setPosition(worldPosition.x, worldPosition.y);
    }

    public setStatus(status: AgentStatus): void {
        if (status === 'walking') {
            this.status = 'walking';

            return;
        }

        this.workStatus = status;
        this.status = status;
    }

    public setWorkStatus(status: RestingAgentStatus): void {
        this.workStatus = status;

        if (this.status !== 'walking') {
            this.status = status;
        }
    }

    public finishWalking(): void {
        this.status = this.workStatus;
    }

    public advanceFrame(): void {
        this.frameIndex = this.frameIndex === 0 ? 1 : 0;
        this.sprite.setTexture(`agent_${this.role}_${this.frameIndex}`);
    }

    public destroy(): void {
        this.label.destroy();
        this.sprite.destroy();
    }
}
