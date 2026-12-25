import Phaser from 'phaser';
import {
    AGENT_VISUAL_SPECS,
    MAP_COLS,
    MAP_ROWS,
    OFFICE_PALETTE,
    TILE_SIZE,
    WORLD_HEIGHT,
    WORLD_WIDTH,
    type AgentRole,
} from '../config/office-config';
import { generateOfficeTextures } from '../utils/pixel-textures';

interface AgentActor {
    role: AgentRole;
    sprite: Phaser.GameObjects.Image;
    label: Phaser.GameObjects.Text;
    frameIndex: 0 | 1;
    phaseOffset: number;
}

export class OfficeScene extends Phaser.Scene {
    private agents: AgentActor[] = [];
    private animTimer = 0;

    public constructor() {
        super({ key: 'OfficeScene' });
    }

    public create(): void {
        generateOfficeTextures(this);

        this.cameras.main.setBackgroundColor(OFFICE_PALETTE.wall);
        this.cameras.main.roundPixels = true;

        this.drawRoom();
        this.drawDecorAndFurniture();
        this.spawnAgents();
        this.configureCamera();

        this.scale.on('resize', this.configureCamera, this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.scale.off('resize', this.configureCamera, this);
        });
    }

    public override update(_time: number, delta: number): void {
        this.animTimer += delta;
        if (this.animTimer < 650) {
            return;
        }

        this.animTimer = 0;

        for (const agent of this.agents) {
            agent.frameIndex = agent.frameIndex === 0 ? 1 : 0;
            const textureKey = `agent_${agent.role}_${agent.frameIndex}`;
            agent.sprite.setTexture(textureKey);
        }
    }

    private drawRoom(): void {
        for (let row = 0; row < MAP_ROWS; row++) {
            for (let col = 0; col < MAP_COLS; col++) {
                const isPerimeterWall =
                    row === 0 || row === 1 || row === MAP_ROWS - 1 || col === 0 || col === MAP_COLS - 1;
                const key = isPerimeterWall ? 'tile_wall' : 'tile_wood';
                this.add
                    .image(col * TILE_SIZE, row * TILE_SIZE, key)
                    .setOrigin(0, 0);
            }
        }

        // Subtle room divider accent strip for manager zone
        const divider = this.add.graphics();
        divider.fillStyle(OFFICE_PALETTE.paperCream, 0.25);
        divider.fillRect(4 * TILE_SIZE, 7 * TILE_SIZE, (MAP_COLS - 8) * TILE_SIZE, 1);
    }

    private drawDecorAndFurniture(): void {
        // Center lounge rug
        this.add.image(14 * TILE_SIZE, 11 * TILE_SIZE, 'prop_rug').setOrigin(0, 0);

        // Corner & side plants
        const plantTiles = [
            { col: 2, row: 2 },
            { col: 29, row: 2 },
            { col: 2, row: 17 },
            { col: 29, row: 17 },
            { col: 15, row: 2 },
        ];

        for (const pt of plantTiles) {
            this.add.image(pt.col * TILE_SIZE, pt.row * TILE_SIZE, 'prop_plant').setOrigin(0, 0);
        }

        // Desks, monitors, and chairs aligned to the 7 agents
        for (const spec of AGENT_VISUAL_SPECS) {
            const x = spec.deskTile.col * TILE_SIZE;
            const y = spec.deskTile.row * TILE_SIZE;

            this.add.image(x, y, 'prop_desk').setOrigin(0, 0);
            this.add.image(x + 10, y - 4, 'prop_monitor').setOrigin(0, 0);
            this.add.image(x + 8, y + TILE_SIZE, 'prop_chair').setOrigin(0, 0);
        }
    }

    private spawnAgents(): void {
        AGENT_VISUAL_SPECS.forEach((spec, index) => {
            const x = (spec.deskTile.col + 0.5) * TILE_SIZE;
            const y = (spec.deskTile.row + 1.0) * TILE_SIZE;

            const sprite = this.add
                .image(x, y, `agent_${spec.role}_0`)
                .setOrigin(0.5, 0.65);

            const label = this.add
                .text(x, y + 11, spec.label, {
                    fontFamily: 'monospace',
                    fontSize: '7px',
                    color: '#f2e8cf',
                    backgroundColor: '#2e3047',
                    padding: { x: 2, y: 1 },
                })
                .setOrigin(0.5, 0);

            this.agents.push({
                role: spec.role,
                sprite,
                label,
                frameIndex: 0,
                phaseOffset: index * 120,
            });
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
