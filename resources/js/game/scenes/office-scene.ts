import Phaser from 'phaser';
import {
    AGENT_VISUAL_SPECS,
    MAP_COLS,
    MAP_ROWS,
    OFFICE_PALETTE,
    TILE_SIZE,
    WORLD_HEIGHT,
    WORLD_WIDTH,
} from '../config/office-config';
import type { AgentRole } from '../config/office-config';
import { OfficeAgent } from '../entities/office-agent';
import type { AgentStatus } from '../entities/office-agent';
import { MovementSystem } from '../systems/movement-system';
import type { MovementDirection } from '../systems/movement-system';
import type { OfficeGrid } from '../systems/office-grid';
import {
    createOfficeLayoutGrid,
    getSeatPosition,
} from '../systems/office-grid';
import { pointerHitsAgentSprite } from '../systems/office-grid';
import { PathfindingSystem } from '../systems/pathfinding-system';
import { generateOfficeTextures } from '../utils/pixel-textures';

export class OfficeScene extends Phaser.Scene {
    public readonly officeGrid: OfficeGrid;
    public readonly movementSystem: MovementSystem;
    public readonly pathfindingSystem: PathfindingSystem;

    private agents: OfficeAgent[] = [];
    private selectedAgent: OfficeAgent | null = null;
    private selectionIndicator: Phaser.GameObjects.Graphics | null = null;
    private feedbackText: Phaser.GameObjects.Text | null = null;
    private feedbackTimer: Phaser.Time.TimerEvent | null = null;
    private pointerDownHandler:
        ((pointer: Phaser.Input.Pointer) => void) | null = null;
    private selectedAgentStatus: AgentStatus | null = null;
    private animTimer = 0;

    public constructor() {
        super({ key: 'OfficeScene' });
        this.officeGrid = createOfficeLayoutGrid();
        this.movementSystem = new MovementSystem(this.officeGrid);
        this.pathfindingSystem = new PathfindingSystem(
            this.officeGrid,
            this.movementSystem,
        );
    }

    public create(): void {
        generateOfficeTextures(this);

        this.cameras.main.setBackgroundColor(OFFICE_PALETTE.wall);
        this.cameras.main.roundPixels = true;

        this.drawRoom();
        this.drawDecorAndFurniture();
        this.spawnAgents();
        this.configureCamera();
        this.configurePointerInteraction();

        this.scale.on('resize', this.configureCamera, this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.scale.off('resize', this.configureCamera, this);

            if (this.pointerDownHandler) {
                this.input.off('pointerdown', this.pointerDownHandler);
            }

            this.feedbackTimer?.remove(false);
            this.feedbackText?.destroy();
            this.selectionIndicator?.destroy();

            for (const agent of this.agents) {
                this.movementSystem.unregisterAgent(agent);
            }
        });
    }

    public override update(_time: number, delta: number): void {
        this.pathfindingSystem.update(delta, this.agents);
        this.updateSelectionIndicator();
        this.notifySelectedAgentStatus();

        this.animTimer += delta;

        if (this.animTimer < 650) {
            return;
        }

        this.animTimer = 0;

        for (const agent of this.agents) {
            agent.advanceFrame();
        }
    }

    private drawRoom(): void {
        for (let row = 0; row < MAP_ROWS; row++) {
            for (let col = 0; col < MAP_COLS; col++) {
                const isPerimeterWall =
                    row === 0 ||
                    row === 1 ||
                    row === MAP_ROWS - 1 ||
                    col === 0 ||
                    col === MAP_COLS - 1;
                const key = isPerimeterWall ? 'tile_wall' : 'tile_wood';
                this.add
                    .image(col * TILE_SIZE, row * TILE_SIZE, key)
                    .setOrigin(0, 0);
            }
        }

        // Subtle room divider accent strip for manager zone
        const divider = this.add.graphics();
        divider.fillStyle(OFFICE_PALETTE.paperCream, 0.25);
        divider.fillRect(
            4 * TILE_SIZE,
            7 * TILE_SIZE,
            (MAP_COLS - 8) * TILE_SIZE,
            1,
        );
    }

    private drawDecorAndFurniture(): void {
        // Center lounge rug
        this.add
            .image(14 * TILE_SIZE, 11 * TILE_SIZE, 'prop_rug')
            .setOrigin(0, 0);

        // Corner & side plants
        const plantTiles = [
            { col: 2, row: 2 },
            { col: 29, row: 2 },
            { col: 2, row: 17 },
            { col: 29, row: 17 },
            { col: 15, row: 2 },
        ];

        for (const pt of plantTiles) {
            this.add
                .image(pt.col * TILE_SIZE, pt.row * TILE_SIZE, 'prop_plant')
                .setOrigin(0, 0);
        }

        // Desks, monitors, and chairs aligned to the 7 agents
        for (const spec of AGENT_VISUAL_SPECS) {
            const x = spec.deskTile.col * TILE_SIZE;
            const y = spec.deskTile.row * TILE_SIZE;

            this.add.image(x, y, 'prop_desk').setOrigin(0, 0);
            this.add.image(x + 10, y - 4, 'prop_monitor').setOrigin(0, 0);
            this.add.image(x, y + TILE_SIZE, 'prop_chair').setOrigin(0, 0);
        }
    }

    private spawnAgents(): void {
        const agentNames: Record<AgentRole, string> = {
            manager: 'Atlas',
            researcher: 'Nova',
            developer: 'Cipher',
            designer: 'Pixel',
            analyst: 'Ledger',
            qa_tester: 'Sentinel',
            secretary: 'Grace',
        };

        AGENT_VISUAL_SPECS.forEach((spec) => {
            const agent = new OfficeAgent(this, spec, {
                id: `agent-${spec.role}`,
                name: agentNames[spec.role],
                role: spec.role,
                gridPosition: getSeatPosition(spec.deskTile),
                status: 'idle',
            });

            agent.sprite
                .setInteractive({ useHandCursor: true })
                .on('pointerdown', (pointer: Phaser.Input.Pointer) => {
                    pointer.event?.stopPropagation();
                    this.selectAgent(agent);
                });

            this.movementSystem.registerAgent(agent);
            this.agents.push(agent);
        });
    }

    public moveAgent(agentId: string, direction: MovementDirection): boolean {
        const agent = this.agents.find((item) => item.id === agentId);

        return agent ? this.movementSystem.moveAgent(agent, direction) : false;
    }

    public moveAllAgents(direction: MovementDirection): void {
        for (const agent of this.agents) {
            this.movementSystem.moveAgent(agent, direction);
        }
    }

    public setAgentDestination(
        agentId: string,
        goal: { col: number; row: number },
    ): boolean {
        const agent = this.agents.find((item) => item.id === agentId);

        return agent
            ? this.pathfindingSystem.setDestination(agent, goal)
            : false;
    }

    public cancelAgentDestination(agentId: string): void {
        const agent = this.agents.find((item) => item.id === agentId);

        if (agent) {
            this.pathfindingSystem.cancelDestination(agent);
        }
    }

    private configurePointerInteraction(): void {
        this.pointerDownHandler = (pointer: Phaser.Input.Pointer) => {
            const hitObjects = this.input.hitTestPointer(pointer);
            const agentSprites = this.agents.map((agent) => agent.sprite);

            if (pointerHitsAgentSprite(hitObjects, agentSprites)) {
                return;
            }

            if (!this.selectedAgent) {
                return;
            }

            const goal = this.officeGrid.worldToGrid(
                pointer.worldX,
                pointer.worldY,
            );

            if (
                !this.officeGrid.isInside(goal) ||
                this.officeGrid.isBlocked(goal)
            ) {
                this.showFeedback(
                    'Invalid destination',
                    pointer.worldX,
                    pointer.worldY,
                );

                return;
            }

            const accepted = this.setAgentDestination(
                this.selectedAgent.id,
                goal,
            );

            if (!accepted) {
                this.showFeedback(
                    'No route available',
                    pointer.worldX,
                    pointer.worldY,
                );
            } else {
                this.showFeedback(
                    'Moving to destination',
                    pointer.worldX,
                    pointer.worldY,
                );
            }
        };

        this.input.on('pointerdown', this.pointerDownHandler);
    }

    private selectAgent(agent: OfficeAgent): void {
        this.selectedAgent = agent;

        if (!this.selectionIndicator) {
            this.selectionIndicator = this.add.graphics();
            this.selectionIndicator.setDepth(20);
        }

        this.updateSelectionIndicator();
        this.selectedAgentStatus = agent.status;

        const registryCallback = this.registry.get('onOfficeAgentSelected') as
            | ((agent: {
                  id: string;
                  name: string;
                  role: AgentRole;
                  status: string;
              }) => void)
            | undefined;

        registryCallback?.({
            id: agent.id,
            name: agent.name,
            role: agent.role,
            status: agent.status,
        });
    }

    private notifySelectedAgentStatus(): void {
        if (!this.selectedAgent) {
            return;
        }

        if (this.selectedAgentStatus === this.selectedAgent.status) {
            return;
        }

        this.selectedAgentStatus = this.selectedAgent.status;

        const registryCallback = this.registry.get('onOfficeAgentSelected') as
            | ((agent: {
                  id: string;
                  name: string;
                  role: AgentRole;
                  status: string;
              }) => void)
            | undefined;

        registryCallback?.({
            id: this.selectedAgent.id,
            name: this.selectedAgent.name,
            role: this.selectedAgent.role,
            status: this.selectedAgent.status,
        });
    }

    private updateSelectionIndicator(): void {
        if (!this.selectionIndicator || !this.selectedAgent) {
            this.selectionIndicator?.clear();

            return;
        }

        this.selectionIndicator.clear();
        this.selectionIndicator.lineStyle(1, OFFICE_PALETTE.highlightGold, 1);
        this.selectionIndicator.strokeRect(
            this.selectedAgent.sprite.x - 10,
            this.selectedAgent.sprite.y - 13,
            20,
            24,
        );
    }

    private showFeedback(message: string, x: number, y: number): void {
        if (this.feedbackText) {
            this.feedbackText.destroy();
        }

        const registryCallback = this.registry.get(
            'onOfficeInteractionFeedback',
        ) as ((message: string) => void) | undefined;

        registryCallback?.(message);

        this.feedbackText = this.add
            .text(x, y - 8, message, {
                fontFamily: 'monospace',
                fontSize: '7px',
                color: '#f2e8cf',
                backgroundColor: '#2e3047',
                padding: { x: 3, y: 2 },
            })
            .setOrigin(0.5, 1)
            .setDepth(30);

        this.feedbackTimer?.remove(false);
        this.feedbackTimer = this.time.delayedCall(1400, () => {
            this.feedbackText?.destroy();
            this.feedbackText = null;
            this.feedbackTimer = null;
        });
    }

    private configureCamera(): void {
        const viewWidth = Math.max(this.scale.width, 1);
        const viewHeight = Math.max(this.scale.height, 1);

        const zoomX = viewWidth / WORLD_WIDTH;
        const zoomY = viewHeight / WORLD_HEIGHT;
        const zoom = Math.max(Math.min(zoomX, zoomY) * 0.96, 1);

        const cam = this.cameras.main;
        cam.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        cam.setZoom(zoom);
        cam.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    }
}
