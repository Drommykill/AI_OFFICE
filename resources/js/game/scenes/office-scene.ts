import Phaser from 'phaser';
import {
    AGENT_BLUEPRINTS,
    FURNITURE_ZONES,
    MAP_COLS,
    MAP_ROWS,
    OFFICE_FLOOR_ZONES,
    OFFICE_PALETTE,
    TILE_SIZE,
    WORLD_HEIGHT,
    WORLD_WIDTH,
} from '../config/office-config';
import type {
    AgentInspection,
    AgentRole,
    AgentStatus,
    FurnitureZone,
} from '../config/office-config';
import { OfficeAgent } from '../entities/office-agent';
import type { RestingAgentStatus } from '../entities/office-agent';
import { MovementSystem } from '../systems/movement-system';
import type { MovementDirection } from '../systems/movement-system';
import type { OfficeGrid } from '../systems/office-grid';
import {
    createOfficeLayoutGrid,
    pointerHitsAgentSprite,
} from '../systems/office-grid';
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
    private speechBubble: Phaser.GameObjects.Text | null = null;
    private speechBubbleTimer: Phaser.Time.TimerEvent | null = null;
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
        this.drawFloorZones();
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
            this.speechBubbleTimer?.remove(false);
            this.feedbackText?.destroy();
            this.speechBubble?.destroy();
            this.selectionIndicator?.destroy();

            for (const agent of this.agents) {
                this.movementSystem.unregisterAgent(agent);
                agent.destroy();
            }

            this.agents = [];
            this.selectedAgent = null;
        });
    }

    public override update(_time: number, delta: number): void {
        this.pathfindingSystem.update(delta, this.agents);
        this.updateSelectionIndicator();
        this.notifySelectedAgentStatus();
        this.updateSpeechBubblePosition();

        this.animTimer += delta;

        if (this.animTimer < 650) {
            return;
        }

        this.animTimer = 0;

        for (const agent of this.agents) {
            agent.advanceFrame();
        }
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

    public setAgentStatus(
        agentId: string,
        status: RestingAgentStatus,
    ): boolean {
        const agent = this.agents.find((item) => item.id === agentId);

        if (!agent) {
            return false;
        }

        agent.setWorkStatus(status);

        return true;
    }

    public cancelAgentDestination(agentId: string): void {
        const agent = this.agents.find((item) => item.id === agentId);

        if (agent) {
            this.pathfindingSystem.cancelDestination(agent);
        }
    }

    private drawRoom(): void {
        for (let row = 0; row < MAP_ROWS; row++) {
            for (let col = 0; col < MAP_COLS; col++) {
                const isPerimeterWall =
                    row === 0 ||
                    row === MAP_ROWS - 1 ||
                    col === 0 ||
                    col === MAP_COLS - 1;
                const key = isPerimeterWall ? 'tile_wall' : 'tile_wood';
                this.add
                    .image(col * TILE_SIZE, row * TILE_SIZE, key)
                    .setOrigin(0, 0)
                    .setDepth(0);
            }
        }
    }

    private drawFloorZones(): void {
        for (const zone of OFFICE_FLOOR_ZONES) {
            const x = zone.tile.col * TILE_SIZE;
            const y = zone.tile.row * TILE_SIZE;
            const graphics = this.add.graphics().setDepth(1);
            graphics.fillStyle(zone.color, zone.alpha);
            graphics.fillRect(
                x,
                y,
                zone.width * TILE_SIZE,
                zone.height * TILE_SIZE,
            );

            const labelColor = zone.id === 'meeting' ? '#f2e8cf' : '#2e3047';
            this.add
                .text(x + 4, y + 3, zone.label, {
                    fontFamily: 'monospace',
                    fontSize: '6px',
                    color: labelColor,
                })
                .setOrigin(0, 0)
                .setDepth(2)
                .setAlpha(0.65);
        }
    }

    private drawDecorAndFurniture(): void {
        for (const zone of FURNITURE_ZONES) {
            switch (zone.kind) {
                case 'workstation':
                    this.drawWorkstation(zone);
                    break;
                case 'meeting-table':
                    this.add
                        .image(
                            zone.tile.col * TILE_SIZE,
                            zone.tile.row * TILE_SIZE,
                            'prop_meeting_table',
                        )
                        .setOrigin(0, 0)
                        .setDepth(5);
                    break;
                case 'pantry-counter':
                    this.add
                        .image(
                            zone.tile.col * TILE_SIZE,
                            zone.tile.row * TILE_SIZE,
                            'prop_pantry',
                        )
                        .setOrigin(0, 0)
                        .setDepth(5);
                    break;
                case 'plant':
                    this.add
                        .image(
                            zone.tile.col * TILE_SIZE,
                            zone.tile.row * TILE_SIZE,
                            'prop_plant',
                        )
                        .setOrigin(0, 0)
                        .setDepth(5);
                    break;
            }
        }
    }

    private drawWorkstation(zone: FurnitureZone): void {
        if (!zone.agentRole) {
            return;
        }

        const blueprint = AGENT_BLUEPRINTS.find(
            (agent) => agent.id === zone.agentRole,
        );

        if (!blueprint) {
            return;
        }

        const x = zone.tile.col * TILE_SIZE;
        const y = zone.tile.row * TILE_SIZE;

        this.add.image(x, y, 'prop_desk').setOrigin(0, 0).setDepth(5);
        this.add
            .image(x + 8, y + 1, 'prop_monitor')
            .setOrigin(0, 0)
            .setDepth(6);
        this.add
            .image(
                blueprint.spawnTile.col * TILE_SIZE,
                blueprint.spawnTile.row * TILE_SIZE,
                'prop_chair',
            )
            .setOrigin(0, 0)
            .setDepth(7);

        const props: Partial<Record<AgentRole, string>> = {
            researcher: 'prop_book',
            designer: 'prop_swatches',
            analyst: 'prop_chart',
            qa_tester: 'prop_checklist',
            secretary: 'prop_clipboard',
        };
        const propKey = props[blueprint.id];

        if (propKey) {
            this.add
                .image(x + 18, y + 6, propKey)
                .setOrigin(0, 0)
                .setDepth(7);
        }

        if (blueprint.id === 'developer') {
            this.add
                .image(x + 1, y + 1, 'prop_monitor')
                .setOrigin(0, 0)
                .setDepth(6);
        }

        if (blueprint.id === 'designer') {
            this.add
                .image(x + 4, y + 11, 'prop_stylus')
                .setOrigin(0, 0)
                .setDepth(8);
        }
    }

    private spawnAgents(): void {
        for (const blueprint of AGENT_BLUEPRINTS) {
            const agent = new OfficeAgent(this, blueprint, {
                id: `agent-${blueprint.id}`,
                gridPosition: { ...blueprint.spawnTile },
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
                    'Tujuan tidak bisa dilewati',
                    pointer.worldX,
                    pointer.worldY,
                );

                return;
            }

            const accepted = this.setAgentDestination(
                this.selectedAgent.id,
                goal,
            );

            this.showFeedback(
                accepted ? 'Berjalan ke tujuan' : 'Rute tidak tersedia',
                pointer.worldX,
                pointer.worldY,
            );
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
        this.publishAgentInspection(agent);
        this.showAgentSpeechBubble(agent);
    }

    private notifySelectedAgentStatus(): void {
        if (
            !this.selectedAgent ||
            this.selectedAgentStatus === this.selectedAgent.status
        ) {
            return;
        }

        this.selectedAgentStatus = this.selectedAgent.status;
        this.publishAgentInspection(this.selectedAgent);
    }

    private publishAgentInspection(agent: OfficeAgent): void {
        const callback = this.registry.get('onOfficeAgentSelected') as
            ((inspection: AgentInspection) => void) | undefined;

        callback?.({
            id: agent.id,
            displayName: agent.name,
            role: agent.role,
            roleTitle: agent.blueprint.roleTitle,
            accentHex: agent.blueprint.accentHex,
            status: agent.status,
            summary: agent.blueprint.summary,
            currentTaskHint: agent.blueprint.currentTaskHint,
        });
    }

    private showAgentSpeechBubble(agent: OfficeAgent): void {
        this.speechBubble?.destroy();
        this.speechBubbleTimer?.remove(false);

        this.speechBubble = this.add
            .text(
                agent.sprite.x,
                agent.sprite.y - 15,
                agent.blueprint.currentTaskHint,
                {
                    fontFamily: 'monospace',
                    fontSize: '7px',
                    color: '#2e3047',
                    backgroundColor: '#f2e8cf',
                    padding: { x: 4, y: 3 },
                    wordWrap: { width: 120 },
                    align: 'center',
                },
            )
            .setOrigin(0.5, 1)
            .setDepth(30);

        this.speechBubbleTimer = this.time.delayedCall(2200, () => {
            this.speechBubble?.destroy();
            this.speechBubble = null;
            this.speechBubbleTimer = null;
        });
    }

    private updateSpeechBubblePosition(): void {
        if (!this.speechBubble || !this.selectedAgent) {
            return;
        }

        this.speechBubble.setPosition(
            this.selectedAgent.sprite.x,
            this.selectedAgent.sprite.y - 15,
        );
    }

    private updateSelectionIndicator(): void {
        if (!this.selectionIndicator || !this.selectedAgent) {
            this.selectionIndicator?.clear();

            return;
        }

        this.selectionIndicator.clear();
        this.selectionIndicator.lineStyle(
            1,
            Number.parseInt(
                this.selectedAgent.blueprint.accentHex.slice(1),
                16,
            ),
            1,
        );
        this.selectionIndicator.strokeRect(
            this.selectedAgent.sprite.x - 10,
            this.selectedAgent.sprite.y - 13,
            20,
            24,
        );
    }

    private showFeedback(message: string, x: number, y: number): void {
        this.feedbackText?.destroy();

        const callback = this.registry.get('onOfficeInteractionFeedback') as
            ((message: string) => void) | undefined;

        callback?.(message);

        this.feedbackText = this.add
            .text(x, y - 8, message, {
                fontFamily: 'monospace',
                fontSize: '7px',
                color: '#f2e8cf',
                backgroundColor: '#2e3047',
                padding: { x: 3, y: 2 },
            })
            .setOrigin(0.5, 1)
            .setDepth(31);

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

        const camera = this.cameras.main;
        camera.setZoom(zoom);
        camera.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    }
}
