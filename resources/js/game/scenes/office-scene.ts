import Phaser from 'phaser';
import type {
    OfficeActivitySnapshot,
    OfficeAgentBehavior,
    OfficeAgentDestination,
    OfficeActivityTask,
    OfficeTaskStatus,
    WorkPlanAgent,
} from '../../lib/office-activity';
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

interface SpeechBubble {
    container: Phaser.GameObjects.Container;
    timer: Phaser.Time.TimerEvent | null;
    isBelowAgent: boolean;
}

const officeRoleByWorkPlanAgent: Record<WorkPlanAgent, AgentRole> = {
    atlas: 'manager',
    nova: 'researcher',
    cipher: 'developer',
    pixel: 'designer',
    ledger: 'analyst',
    sentinel: 'qa_tester',
    grace: 'secretary',
};

const workPlanAgentByOfficeRole: Record<AgentRole, WorkPlanAgent> = {
    manager: 'atlas',
    researcher: 'nova',
    developer: 'cipher',
    designer: 'pixel',
    analyst: 'ledger',
    qa_tester: 'sentinel',
    secretary: 'grace',
};

const taskPriority: Record<OfficeTaskStatus, number> = {
    processing: 0,
    pending: 1,
    blocked: 2,
    completed: 3,
    failed: 4,
};

export class OfficeScene extends Phaser.Scene {
    public readonly officeGrid: OfficeGrid;
    public readonly movementSystem: MovementSystem;
    public readonly pathfindingSystem: PathfindingSystem;

    private agents: OfficeAgent[] = [];
    private selectedAgent: OfficeAgent | null = null;
    private selectionIndicator: Phaser.GameObjects.Graphics | null = null;
    private feedbackText: Phaser.GameObjects.Text | null = null;
    private feedbackTimer: Phaser.Time.TimerEvent | null = null;
    private readonly speechBubbles = new Map<string, SpeechBubble>();
    private readonly assignedTasks = new Map<AgentRole, OfficeActivityTask>();
    private readonly appliedBehaviorIds = new Map<string, string>();
    private readonly pendingAgentSpeech = new Map<string, string>();
    private readonly pendingAgentPartners = new Map<string, string>();
    private officeActivitySignature = 'uninitialized';
    private latestOfficeActivity: OfficeActivitySnapshot | null = null;
    private officeActivityChangeHandler: (() => void) | null = null;
    private pointerDownHandler:
        ((pointer: Phaser.Input.Pointer) => void) | null = null;
    private selectedAgentStatus: AgentStatus | null = null;
    private animTimer = 0;
    private userInteractionPauseUntil = 0;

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
        this.drawWallFeatures();
        this.drawFloorZones();
        this.drawDecorAndFurniture();
        this.spawnAgents();
        this.officeActivityChangeHandler = () => {
            this.applyOfficeActivity(
                this.registry.get(
                    'officeWorkPlanActivity',
                ) as OfficeActivitySnapshot | null,
            );
        };
        this.registry.events.on(
            'changedata-officeWorkPlanActivity',
            this.officeActivityChangeHandler,
        );
        this.applyOfficeActivity(
            this.registry.get(
                'officeWorkPlanActivity',
            ) as OfficeActivitySnapshot | null,
        );
        this.configureCamera();
        this.configurePointerInteraction();

        this.scale.on('resize', this.configureCamera, this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.scale.off('resize', this.configureCamera, this);

            if (this.pointerDownHandler) {
                this.input.off('pointerdown', this.pointerDownHandler);
            }

            if (this.officeActivityChangeHandler) {
                this.registry.events.off(
                    'changedata-officeWorkPlanActivity',
                    this.officeActivityChangeHandler,
                );
            }

            this.feedbackTimer?.remove(false);
            this.feedbackText?.destroy();
            this.clearAllSpeechBubbles();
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
        this.applyAutonomousBehaviors();
        this.updateAutonomousSpeech();
        this.updateSelectionIndicator();
        this.notifySelectedAgentStatus();
        this.updateSpeechBubblePositions();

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
        this.noteUserInteraction();
        const agent = this.agents.find((item) => item.id === agentId);

        return agent ? this.movementSystem.moveAgent(agent, direction) : false;
    }

    public moveAllAgents(direction: MovementDirection): void {
        this.noteUserInteraction();

        for (const agent of this.agents) {
            this.movementSystem.moveAgent(agent, direction);
        }
    }

    public setAgentDestination(
        agentId: string,
        goal: { col: number; row: number },
    ): boolean {
        this.noteUserInteraction();
        const agent = this.agents.find((item) => item.id === agentId);

        return agent
            ? this.pathfindingSystem.setDestination(agent, goal)
            : false;
    }

    public setAgentStatus(
        agentId: string,
        status: RestingAgentStatus,
    ): boolean {
        this.noteUserInteraction();
        const agent = this.agents.find((item) => item.id === agentId);

        if (!agent) {
            return false;
        }

        agent.setWorkStatus(status);

        return true;
    }

    public cancelAgentDestination(agentId: string): void {
        this.noteUserInteraction();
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

    private drawWallFeatures(): void {
        const windows = this.add.graphics().setDepth(1);
        const windowColor = 0x9ecbd0;
        const windowGroups = [
            { col: 5, width: 7 },
            { col: 18, width: 8 },
        ];

        for (const window of windowGroups) {
            const x = window.col * TILE_SIZE;
            const y = 2;
            const width = window.width * TILE_SIZE;

            windows.fillStyle(0x243b45, 1);
            windows.fillRoundedRect(x - 2, y - 1, width + 4, 14, 3);
            windows.fillStyle(windowColor, 0.8);
            windows.fillRoundedRect(x, y, width, 10, 2);
            windows.lineStyle(1, 0xe7f4e8, 0.7);
            windows.lineBetween(x + width / 2, y + 1, x + width / 2, y + 9);
            windows.lineBetween(x + 2, y + 5, x + width - 2, y + 5);
            windows.fillStyle(0xffe6a3, 0.55);
            windows.fillTriangle(
                x + 3,
                y + 1,
                x + width / 2,
                y + 1,
                x + 3,
                y + 8,
            );
        }

        const clock = this.add.graphics().setDepth(2);
        clock.fillStyle(0xf2e8cf, 1);
        clock.fillCircle(256, 8, 5);
        clock.lineStyle(1, 0x405748, 1);
        clock.lineBetween(256, 8, 256, 5);
        clock.lineBetween(256, 8, 259, 9);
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

            this.noteUserInteraction();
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
        this.noteUserInteraction();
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
            currentTaskHint: this.getCurrentTaskHint(agent),
        });
    }

    private showAgentSpeechBubble(agent: OfficeAgent): void {
        this.showSpeechBubble(agent, this.getCurrentTaskHint(agent), 3000);
    }

    private showSpeechBubble(
        agent: OfficeAgent,
        message: string,
        duration: number,
    ): void {
        this.clearSpeechBubble(agent.id);

        const displayMessage =
            message.length > 72 ? `${message.slice(0, 69)}...` : message;
        const text = this.add.text(0, 0, displayMessage, {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '8px',
            color: '#243a40',
            wordWrap: { width: 118 },
            align: 'center',
            lineSpacing: 2,
        });
        const width = Math.max(50, Math.min(text.width + 12, 132));
        const height = text.height + 10;
        const isBelowAgent = agent.sprite.y < 58;
        const background = this.add.graphics();

        background.fillStyle(0xf7f7ee, 0.98);
        background.lineStyle(1, 0xd9e4d8, 1);

        if (isBelowAgent) {
            background.fillRoundedRect(-width / 2, 8, width, height, 6);
            background.strokeRoundedRect(-width / 2, 8, width, height, 6);
            background.fillTriangle(-5, 8, 5, 8, 0, 0);
            text.setOrigin(0.5, 0).setPosition(0, 12);
        } else {
            background.fillRoundedRect(
                -width / 2,
                -height - 8,
                width,
                height,
                6,
            );
            background.strokeRoundedRect(
                -width / 2,
                -height - 8,
                width,
                height,
                6,
            );
            background.fillTriangle(-5, -8, 5, -8, 0, 0);
            text.setOrigin(0.5, 1).setPosition(0, -12);
        }

        const container = this.add
            .container(0, 0, [background, text])
            .setDepth(30)
            .setAlpha(0)
            .setScale(0.9);
        const bubble: SpeechBubble = {
            container,
            timer: null,
            isBelowAgent,
        };
        this.speechBubbles.set(agent.id, bubble);
        this.positionSpeechBubble(agent, bubble);

        this.tweens.add({
            targets: container,
            alpha: 1,
            scale: 1,
            duration: 180,
            ease: 'Back.Out',
        });

        bubble.timer = this.time.delayedCall(duration, () => {
            this.dismissSpeechBubble(agent.id, bubble);
        });
    }

    private updateSpeechBubblePositions(): void {
        for (const [agentId, bubble] of this.speechBubbles) {
            const agent = this.agents.find((item) => item.id === agentId);

            if (agent) {
                this.positionSpeechBubble(
                    agent,
                    bubble,
                );
            }
        }
    }

    private positionSpeechBubble(
        agent: OfficeAgent,
        bubble: SpeechBubble,
    ): void {
        const x = Phaser.Math.Clamp(
            agent.sprite.x,
            68,
            WORLD_WIDTH - 68,
        );
        const y = bubble.isBelowAgent
            ? agent.sprite.y + 26
            : agent.sprite.y - 34;

        bubble.container.setPosition(x, y);
    }

    private dismissSpeechBubble(agentId: string, bubble: SpeechBubble): void {
        if (this.speechBubbles.get(agentId) !== bubble) {
            return;
        }

        this.speechBubbles.delete(agentId);
        bubble.timer?.remove(false);
        bubble.timer = null;
        this.tweens.add({
            targets: bubble.container,
            alpha: 0,
            scale: 0.92,
            duration: 140,
            ease: 'Quad.In',
            onComplete: () => bubble.container.destroy(),
        });
    }

    private clearSpeechBubble(agentId: string): void {
        const bubble = this.speechBubbles.get(agentId);

        if (!bubble) {
            return;
        }

        this.speechBubbles.delete(agentId);
        bubble.timer?.remove(false);
        this.tweens.killTweensOf(bubble.container);
        bubble.container.destroy();
    }

    private clearAllSpeechBubbles(): void {
        for (const agentId of this.speechBubbles.keys()) {
            this.clearSpeechBubble(agentId);
        }
    }

    private getCurrentTaskHint(agent: OfficeAgent): string {
        const task = this.assignedTasks.get(agent.role);

        if (!task) {
            return agent.blueprint.currentTaskHint;
        }

        return task.status === 'processing'
            ? `Sedang mengerjakan: ${task.title}`
            : `Menunggu giliran: ${task.title}`;
    }

    private applyOfficeActivity(
        activity: OfficeActivitySnapshot | null,
    ): void {
        const signature = activity === null ? 'none' : JSON.stringify(activity);

        if (signature === this.officeActivitySignature) {
            return;
        }

        this.officeActivitySignature = signature;
        this.latestOfficeActivity = activity;

        const nextTasks = new Map<AgentRole, OfficeActivityTask>();

        if (activity?.work_plan) {
            for (const agent of this.agents) {
                const candidates = activity.work_plan.tasks
                    .filter(
                        (task) =>
                            officeRoleByWorkPlanAgent[task.assigned_agent] ===
                                agent.role &&
                            (task.status === 'processing' ||
                                task.status === 'pending' ||
                                task.status === 'blocked'),
                    )
                    .sort((left, right) => {
                        return (
                            taskPriority[left.status] -
                            taskPriority[right.status]
                        );
                    });
                const task = candidates[0];

                if (task) {
                    nextTasks.set(agent.role, task);
                }
            }
        }

        const previousTasks = new Map(this.assignedTasks);

        this.assignedTasks.clear();

        for (const [role, task] of nextTasks) {
            this.assignedTasks.set(role, task);
        }

        for (const agent of this.agents) {
            const previousTask = previousTasks.get(agent.role);
            const nextTask = nextTasks.get(agent.role);
            const isSameTask =
                previousTask?.id === nextTask?.id &&
                previousTask?.status === nextTask?.status &&
                previousTask?.title === nextTask?.title;

            if (isSameTask) {
                continue;
            }

            this.pathfindingSystem.cancelDestination(agent);
            this.pendingAgentSpeech.delete(agent.id);
            this.pendingAgentPartners.delete(agent.id);
            agent.setWorkStatus(
                nextTask?.status === 'processing'
                    ? 'working'
                    : nextTask
                      ? 'waiting'
                      : 'idle',
            );

            const accepted = this.pathfindingSystem.setDestination(
                agent,
                agent.blueprint.spawnTile,
            );

            if (!accepted) {
                this.showFeedback(
                    `Rute ke workstation ${agent.name} belum tersedia`,
                    agent.sprite.x,
                    agent.sprite.y,
                );
            }

            if (this.selectedAgent === agent) {
                this.selectedAgentStatus = agent.status;
                this.publishAgentInspection(agent);
            }

            if (nextTask) {
                this.showSpeechBubble(
                    agent,
                    this.getCurrentTaskHint(agent),
                    2800,
                );
            } else {
                this.appliedBehaviorIds.delete(agent.id);
            }
        }

        this.applyAutonomousBehaviors();
    }

    private applyAutonomousBehaviors(): void {
        if (this.time.now < this.userInteractionPauseUntil) {
            return;
        }

        for (const agent of this.agents) {
            if (this.assignedTasks.has(agent.role)) {
                continue;
            }

            const behavior =
                this.latestOfficeActivity?.agents[
                    workPlanAgentByOfficeRole[agent.role]
                ];

            if (!behavior || this.appliedBehaviorIds.get(agent.id) === behavior.action_id) {
                continue;
            }

            this.appliedBehaviorIds.set(agent.id, behavior.action_id);
            this.applyAgentBehavior(agent, behavior);
        }
    }

    private applyAgentBehavior(
        agent: OfficeAgent,
        behavior: OfficeAgentBehavior,
    ): void {
        const partnerRole = behavior.partner;
        const partner = partnerRole
            ? this.agents.find(
                  (item) => item.role === officeRoleByWorkPlanAgent[partnerRole],
              )
            : undefined;
        const destination =
            partner === undefined
                ? this.getBehaviorDestination(agent, behavior.destination)
                : this.getPartnerDestination(agent, partner) ??
                  this.getBehaviorDestination(agent, behavior.destination);
        const accepted = this.pathfindingSystem.setDestination(agent, destination);

        if (!accepted) {
            this.showFeedback(
                `Rute tujuan AI ${agent.name} belum tersedia`,
                agent.sprite.x,
                agent.sprite.y,
            );

            return;
        }

        agent.setWorkStatus(behavior.speech ? 'communicating' : 'idle');

        if (behavior.speech) {
            this.pendingAgentSpeech.set(agent.id, behavior.speech);

            if (partner) {
                this.pendingAgentPartners.set(agent.id, partner.name);
            }
        }
    }

    private getPartnerDestination(
        agent: OfficeAgent,
        partner: OfficeAgent,
    ): { col: number; row: number } | null {
        const occupiedPositions = this.movementSystem.getOccupiedPositions(
            agent.id,
        );

        return this.officeGrid
            .getWalkableNeighbors(partner.gridPosition)
            .filter(
                (position) =>
                    !occupiedPositions.some(
                        (occupied) =>
                            occupied.col === position.col &&
                            occupied.row === position.row,
                    ),
            )
            .map((position) => ({
                position,
                path: this.pathfindingSystem.findPath(
                    agent.gridPosition,
                    position,
                    occupiedPositions,
                ),
            }))
            .filter(
                ({ position, path }) =>
                    path.length > 0 ||
                    (agent.gridPosition.col === position.col &&
                        agent.gridPosition.row === position.row),
            )
            .sort((left, right) => left.path.length - right.path.length)[0]
            ?.position ?? null;
    }

    private getBehaviorDestination(
        agent: OfficeAgent,
        destination: OfficeAgentDestination,
    ): { col: number; row: number } {
        switch (destination) {
            case 'workstation':
                return agent.blueprint.spawnTile;
            case 'meeting':
                return this.agents.indexOf(agent) % 2 === 0
                    ? { col: 15, row: 8 }
                    : { col: 24, row: 8 };
            case 'pantry':
                return { col: 7, row: 16 };
            case 'research':
                return { col: 15, row: 3 };
        }
    }

    private updateAutonomousSpeech(): void {
        for (const [agentId, speech] of this.pendingAgentSpeech) {
            const agent = this.agents.find((item) => item.id === agentId);

            if (!agent) {
                this.pendingAgentSpeech.delete(agentId);

                continue;
            }

            if (
                this.movementSystem.isMoving(agent) ||
                this.pathfindingSystem.hasDestination(agent)
            ) {
                continue;
            }

            this.pendingAgentSpeech.delete(agentId);
            agent.setWorkStatus('idle');
            this.showSpeechBubble(agent, speech, 3200);
            const partnerName = this.pendingAgentPartners.get(agentId);
            this.pendingAgentPartners.delete(agentId);
            this.publishInteractionFeedback(
                partnerName
                    ? `${agent.name} berbicara kepada ${partnerName}: ${speech}`
                    : `${agent.name}: ${speech}`,
            );
        }
    }

    private noteUserInteraction(): void {
        this.userInteractionPauseUntil = this.time.now + 6500;
        this.pendingAgentSpeech.clear();
        this.pendingAgentPartners.clear();
    }

    private updateSelectionIndicator(): void {
        if (!this.selectionIndicator || !this.selectedAgent) {
            this.selectionIndicator?.clear();

            return;
        }

        this.selectionIndicator.clear();
        const color = Number.parseInt(
            this.selectedAgent.blueprint.accentHex.slice(1),
            16,
        );
        const pulse = 0.82 + Math.sin(this.time.now / 220) * 0.12;
        const x = this.selectedAgent.sprite.x;
        const y = this.selectedAgent.sprite.y + 7;

        this.selectionIndicator.fillStyle(color, 0.14 * pulse);
        this.selectionIndicator.fillEllipse(x, y, 34, 12);
        this.selectionIndicator.lineStyle(1.5, color, pulse);
        this.selectionIndicator.strokeEllipse(x, y, 34, 12);
    }

    private showFeedback(message: string, x: number, y: number): void {
        this.feedbackText?.destroy();
        this.publishInteractionFeedback(message);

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

    private publishInteractionFeedback(message: string): void {
        const callback = this.registry.get('onOfficeInteractionFeedback') as
            ((feedback: string) => void) | undefined;

        callback?.(message);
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
