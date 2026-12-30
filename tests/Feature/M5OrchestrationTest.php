<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Jobs\GenerateWorkPlanReportJob;
use App\Jobs\RunWorkPlanTaskJob;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\AgentTaskOutputValidator;
use App\Services\Ai\FakeAiProvider;
use Illuminate\Support\Facades\Queue;
use Illuminate\Validation\ValidationException;

final class OrchestrationFakeAiProvider extends FakeAiProvider
{
    /**
     * @var list<array<string, mixed>>
     */
    public array $optionsSeen = [];

    /**
     * @var list<string>
     */
    public array $promptsSeen = [];

    public function generate(string $prompt, array $options = []): array
    {
        $this->optionsSeen[] = $options;
        $this->promptsSeen[] = $prompt;
        $model = is_string($options['model'] ?? null) ? $options['model'] : 'fake';
        $format = $options['format'] ?? null;

        if (is_array($format) && isset($format['properties']['bullets'])) {
            $content = json_encode([
                'bullets' => [
                    'Laporan Atlas: Nova menyelesaikan riset dan menyediakan ringkasan sebagai artifact.',
                    'Cipher menyelesaikan tinjauan teknis dan menyediakan artifact untuk ditinjau.',
                    'Artifact tersedia sebagai payload preview dan unduh.',
                    'Belum ada klaim bahwa kode dijalankan atau diuji di browser.',
                    'Asumsi layanan eksternal tidak digunakan.',
                ],
            ], JSON_THROW_ON_ERROR);
        } elseif ($format === 'json' || is_array($format)) {
            $content = json_encode([
                'summary' => 'Task selesai dengan hasil yang dapat ditinjau.',
                'evidence' => ['Bukti lokal yang tersedia.'],
                'assumptions' => ['Data eksternal tidak digunakan.'],
                'artifact' => [
                    'name' => 'ringkasan.txt',
                    'media_type' => 'text/plain',
                    'content' => 'Artifact disimpan sebagai payload.',
                ],
            ], JSON_THROW_ON_ERROR);
        } else {
            $content = 'Laporan Atlas: seluruh task selesai dan artifact tersedia sebagai payload.';
        }

        return [
            'content' => $content,
            'model' => $model,
            'raw' => ['response' => $content],
        ];
    }
}

function orchestrationPlanPayload(): array
{
    return [
        'objective' => 'Menyusun ringkasan hasil riset.',
        'requirements' => ['Gunakan hasil task dan nyatakan asumsi.'],
        'tasks' => [
            [
                'id' => 'research',
                'title' => 'Kumpulkan bukti lokal',
                'assigned_role' => 'nova',
                'depends_on' => [],
            ],
            [
                'id' => 'technical-review',
                'title' => 'Tinjau implikasi teknis',
                'assigned_role' => 'cipher',
                'depends_on' => ['research'],
            ],
        ],
        'expected_outputs' => ['Ringkasan dan artifact payload.'],
        'acceptance_criteria' => ['Task selesai dan hasil tercatat.'],
    ];
}

beforeEach(function () {
    config(['ai.default' => 'fake']);
    Queue::fake();
});

it('executes Atlas plan tasks through Nova and Cipher, stores artifacts, and reports to the Director', function () {
    $provider = new OrchestrationFakeAiProvider;
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation(['title' => 'Orchestration']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => orchestrationPlanPayload(),
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/approve")
        ->assertOk()
        ->assertJsonPath('data.status', 'approved')
        ->assertJsonCount(2, 'data.tasks');

    Queue::assertPushed(RunWorkPlanTaskJob::class, 1);
    $firstTaskJob = Queue::pushed(RunWorkPlanTaskJob::class)->first();
    $firstTaskJob->handle(
        $provider,
        app(AgentRegistry::class),
        app(AgentTaskOutputValidator::class),
    );

    $novaTask = $workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail();
    $cipherTask = $workPlan->tasks()->where('assigned_agent', 'cipher')->firstOrFail();

    expect($novaTask->refresh()->status)->toBe('completed')
        ->and($novaTask->output_summary)->toBe('Task selesai dengan hasil yang dapat ditinjau.')
        ->and($novaTask->artifact_payload['name'])->toBe('ringkasan.txt')
        ->and($novaTask->result_payload['evidence'])->toBe(['Bukti lokal yang tersedia.'])
        ->and($novaTask->result_payload['generation_seconds'])->toBeInt()
        ->and($cipherTask->refresh()->status)->toBe('pending');

    Queue::assertPushed(RunWorkPlanTaskJob::class, 2);
    $dependentTaskJob = Queue::pushed(RunWorkPlanTaskJob::class)->last();
    $dependentTaskJob->handle(
        $provider,
        app(AgentRegistry::class),
        app(AgentTaskOutputValidator::class),
    );
    $firstTaskJob->handle(
        $provider,
        app(AgentRegistry::class),
        app(AgentTaskOutputValidator::class),
    );

    expect($cipherTask->refresh()->status)->toBe('completed')
        ->and(Queue::pushed(RunWorkPlanTaskJob::class))->toHaveCount(2)
        ->and($workPlan->refresh()->status)->toBe('summarizing');

    Queue::assertPushed(GenerateWorkPlanReportJob::class, 1);
    Queue::pushed(GenerateWorkPlanReportJob::class)
        ->first()
        ->handle($provider, app(AgentRegistry::class));

    expect($workPlan->refresh()->status)->toBe('completed')
        ->and($workPlan->report)->toContain('Laporan Atlas')
        ->and($workPlan->tasks()->where('status', 'completed')->count())->toBe(2)
        ->and($provider->optionsSeen)->toHaveCount(3)
        ->and($provider->optionsSeen[0]['model'])->toBe('qwen3:1.7b')
        ->and($provider->optionsSeen[1]['model'])->toBe('qwen3:4b')
        ->and($provider->optionsSeen[2]['model'])->toBe('qwen3:4b')
        ->and($provider->optionsSeen[0]['format']['type'])->toBe('object')
        ->and($provider->optionsSeen[0]['format']['required'])
        ->toBe(['summary', 'evidence', 'assumptions', 'artifact'])
        ->and($provider->optionsSeen[0]['options']['num_predict'])->toBe(2048)
        ->and($provider->optionsSeen[1]['options']['num_predict'])->toBe(4096)
        ->and($provider->optionsSeen[1]['think'])->toBeFalse()
        ->and($provider->optionsSeen[2]['options']['num_predict'])->toBe(1024)
        ->and($provider->optionsSeen[2]['format']['properties']['bullets']['minItems'])->toBe(5)
        ->and($provider->optionsSeen[2]['think'])->toBeFalse()
        ->and($provider->promptsSeen[2])->toContain('Asumsi/keterbatasan')
        ->and($provider->promptsSeen[1])->toContain('Artifact disimpan sebagai payload.')
        ->and($provider->optionsSeen[1]['system'])->toContain('local-first');
});

it('retries invalid agent responses until the output contract is met', function () {
    $provider = new class extends FakeAiProvider
    {
        public int $generationCount = 0;

        /**
         * @var list<string>
         */
        public array $promptsSeen = [];

        public function generate(string $prompt, array $options = []): array
        {
            $this->generationCount++;
            $this->promptsSeen[] = $prompt;
            $content = $this->generationCount < 3
                ? json_encode([
                    'summary' => 'Nova menyelesaikan pekerjaan.',
                    'assumptions' => [],
                    'artifact' => null,
                ], JSON_THROW_ON_ERROR)
                : json_encode([
                    'summary' => 'Nova menyelesaikan pekerjaan.',
                    'evidence' => [],
                    'assumptions' => [],
                    'artifact' => null,
                ], JSON_THROW_ON_ERROR);

            return [
                'content' => $content,
                'model' => 'gemma3:1b',
                'raw' => ['response' => $content],
            ];
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation(['title' => 'Contract repair']);
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Buat checklist QA sebagai file qa-checklist.txt.',
    ]);
    $workPlan = $conversation->workPlans()->create([
        'plan' => orchestrationPlanPayload(),
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/approve")->assertOk();
    Queue::pushed(RunWorkPlanTaskJob::class)
        ->first()
        ->handle(
            $provider,
            app(AgentRegistry::class),
            app(AgentTaskOutputValidator::class),
        );

    $task = $workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail();
    $task->refresh();

    expect($task->error_message)->toBeNull()
        ->and($task->status)->toBe('completed')
        ->and($task->result_payload['evidence'])->toBe([])
        ->and($provider->generationCount)->toBe(3)
        ->and($provider->promptsSeen[0])->toContain('Buat checklist QA sebagai file qa-checklist.txt.')
        ->and($provider->promptsSeen[1])->toContain('evidence dan assumptions wajib berupa array')
        ->and($provider->promptsSeen[2])->toContain('evidence dan assumptions wajib berupa array')
        ->and($workPlan->refresh()->status)->toBe('processing');
});

it('builds ZIP artifacts on the server from validated source files', function () {
    $sourceContent = 'DOWNLOADLY demo source file. This file is generated by the fake provider and packaged by the Laravel server for ZIP artifact verification.';

    $provider = new class($sourceContent) extends FakeAiProvider
    {
        public function __construct(
            private readonly string $sourceContent,
        ) {}

        public function generate(string $prompt, array $options = []): array
        {
            $output = [
                'summary' => 'Membuat ZIP dari file sumber.',
                'evidence' => ['File sumber tersedia dan telah divalidasi.'],
                'assumptions' => [],
                'artifact' => [
                    'name' => 'downloads/demo_files.zip',
                    'media_type' => 'application/zip',
                    'content' => '__SERVER_GENERATE_ZIP__',
                ],
                'files' => [
                    [
                        'path' => 'README.txt',
                        'media_type' => 'text/plain',
                        'content' => $this->sourceContent,
                    ],
                ],
            ];

            $encoded = json_encode($output, JSON_THROW_ON_ERROR);

            return [
                'content' => $encoded,
                'model' => 'fake-zip-test',
                'raw' => ['response' => $encoded],
            ];
        }
    };

    app()->instance(AiProviderInterface::class, $provider);

    $plan = orchestrationPlanPayload();
    $plan['expected_outputs'] = [
        'downloads/demo_files.zip',
        'technical-review.txt',
    ];

    $conversation = createWorkspaceConversation([
        'title' => 'ZIP artifact test',
    ]);

    $workPlan = $conversation->workPlans()->create([
        'plan' => $plan,
        'status' => 'approved',
    ]);

    $task = $workPlan->tasks()->create([
        'task_key' => 'research',
        'title' => 'Membuat ZIP demo',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'pending',
    ]);

    (new RunWorkPlanTaskJob($task->id))->handle(
        $provider,
        app(AgentRegistry::class),
        app(AgentTaskOutputValidator::class),
    );

    $task->refresh();
    $artifact = $task->artifact_payload;

    expect($task->status)->toBe('completed')
        ->and($artifact['name'])->toBe('downloads/demo_files.zip')
        ->and($artifact['media_type'])->toBe('application/zip')
        ->and($artifact)->not->toHaveKey('files');

    $zipContent = base64_decode($artifact['content'], true);

    expect($zipContent)->not->toBeFalse()
        ->and(substr($zipContent, 0, 4))->toBe("PK\x03\x04");

    $temporaryPath = tempnam(sys_get_temp_dir(), 'test-work-plan-zip-');

    expect($temporaryPath)->not->toBeFalse();

    try {
        file_put_contents($temporaryPath, $zipContent);

        $zip = new ZipArchive;
        $opened = $zip->open($temporaryPath);

        expect($opened)->toBeTrue()
            ->and($zip->getFromName('README.txt'))->toBe($sourceContent);

        $zip->close();
    } finally {
        if (is_file($temporaryPath)) {
            unlink($temporaryPath);
        }
    }
});
it('requires each mapped file artifact and repairs a missing deliverable', function () {
    $provider = new class extends FakeAiProvider
    {
        public int $generationCount = 0;

        /**
         * @var list<array<string, mixed>>
         */
        public array $formatsSeen = [];

        public function generate(string $prompt, array $options = []): array
        {
            $this->generationCount++;
            $this->formatsSeen[] = $options['format'];
            $artifact = $this->generationCount === 1
                ? null
                : [
                    'name' => 'nova-brief.txt',
                    'media_type' => 'text/plain',
                    'content' => 'Kebutuhan utama: check-in dan check-out, pencatatan tanggal, nama pegawai, serta ringkasan yang dapat ditinjau oleh tim.',
                ];
            $content = json_encode([
                'summary' => 'Menyusun brief kebutuhan absensi.',
                'evidence' => [],
                'assumptions' => [],
                'artifact' => $artifact,
            ], JSON_THROW_ON_ERROR);

            return [
                'content' => $content,
                'model' => 'qwen3:1.7b',
                'raw' => ['response' => $content],
            ];
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $plan = orchestrationPlanPayload();
    $plan['expected_outputs'] = ['nova-brief.txt', 'index.html'];
    $conversation = createWorkspaceConversation();
    $workPlan = $conversation->workPlans()->create([
        'plan' => $plan,
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/approve")->assertOk();
    Queue::pushed(RunWorkPlanTaskJob::class)
        ->first()
        ->handle(
            $provider,
            app(AgentRegistry::class),
            app(AgentTaskOutputValidator::class),
        );

    $task = $workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail();

    expect($task->refresh()->status)->toBe('completed')
        ->and($task->artifact_payload['name'])->toBe('nova-brief.txt')
        ->and($provider->generationCount)->toBe(2)
        ->and($provider->formatsSeen[0]['properties']['artifact']['type'])->toBe('object')
        ->and($provider->formatsSeen[0]['properties']['artifact']['properties']['name']['enum'])
        ->toBe(['nova-brief.txt'])
        ->and($provider->formatsSeen[0]['properties']['artifact']['properties']['content']['minLength'])->toBe(80)
        ->and($provider->formatsSeen[0]['properties']['files']['items']['properties']['content']['minLength'])->toBe(80)
        ->and($provider->formatsSeen[1])->toBe($provider->formatsSeen[0]);
});

it('sets the constrained HTML artifact length to the validator minimum', function () {
    $provider = new class extends FakeAiProvider
    {
        /**
         * @var array<string, mixed>
         */
        public array $formatSeen = [];

        public function generate(string $prompt, array $options = []): array
        {
            $this->formatSeen = $options['format'];
            $content = '<!doctype html><html><body>'
                .str_repeat('<section><p>Produk unggulan untuk toko online responsif.</p></section>', 30)
                .'</body></html>';
            $output = [
                'summary' => 'Membuat halaman demo toko.',
                'evidence' => [],
                'assumptions' => [],
                'artifact' => [
                    'name' => 'index.html',
                    'media_type' => 'text/html',
                    'content' => $content,
                ],
                'files' => [],
            ];
            $encodedOutput = json_encode($output, JSON_THROW_ON_ERROR);

            return [
                'content' => $encodedOutput,
                'model' => 'qwen3:1.7b',
                'raw' => ['response' => $encodedOutput],
            ];
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $plan = orchestrationPlanPayload();
    $plan['expected_outputs'] = ['index.html', 'technical-review.txt'];
    $conversation = createWorkspaceConversation();
    $workPlan = $conversation->workPlans()->create([
        'plan' => $plan,
        'status' => 'approved',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'research',
        'title' => 'Membuat demo toko',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'pending',
    ]);

    (new RunWorkPlanTaskJob($task->id))->handle(
        $provider,
        app(AgentRegistry::class),
        app(AgentTaskOutputValidator::class),
    );

    expect($task->refresh()->status)->toBe('completed')
        ->and($provider->formatSeen['properties']['artifact']['properties']['content']['minLength'])
        ->toBe(1800);
});

it('rejects HTML artifacts that contain a placeholder instead of a deliverable', function () {
    $content = '<!doctype html><html><body><p>Kode index.html akan disisipkan di sini.</p>'
        .str_repeat('x', 1900)
        .'</body></html>';

    expect(fn () => app(AgentTaskOutputValidator::class)->validate([
        'summary' => 'Task selesai.',
        'evidence' => [],
        'assumptions' => [],
        'artifact' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => $content,
        ],
    ], ['name' => 'index.html', 'media_type' => 'text/html']))
        ->toThrow(ValidationException::class);
});

it('accepts a nested Laravel-style file tree with CSS and PHP sources', function () {
    $validator = app(AgentTaskOutputValidator::class);
    $output = [
        'summary' => 'Membuat halaman Laravel dan aset pendukung.',
        'evidence' => [],
        'assumptions' => [],
        'artifact' => [
            'name' => 'resources/views/attendance/index.blade.php',
            'media_type' => 'text/x-php',
            'content' => '<?php echo "Attendance"; '.str_repeat('// view markup ', 8),
        ],
        'files' => [
            [
                'path' => 'resources/css/app.css',
                'media_type' => 'text/css',
                'content' => 'body { color: #29322c; background: #f7f8f6; } main { max-width: 72rem; margin: 0 auto; padding: 2rem; }',
            ],
            [
                'path' => 'routes/web.php',
                'media_type' => 'text/x-php',
                'content' => "<?php\nRoute::view('/attendance', 'attendance.index');\nRoute::get('/attendance/history', fn () => response()->json([]));",
            ],
        ],
    ];

    $validated = $validator->validate($output, [
        'name' => 'resources/views/attendance/index.blade.php',
        'media_type' => 'text/x-php',
    ]);

    expect($validated['files'])->toHaveCount(2)
        ->and($validated['files'][0]['path'])->toBe('resources/css/app.css')
        ->and($validated['files'][1]['path'])->toBe('routes/web.php');

    $output['files'][0]['content'] = '/* CSS is generated here later. '.str_repeat('x', 80).' */';

    expect(fn () => $validator->validate($output, [
        'name' => 'resources/views/attendance/index.blade.php',
        'media_type' => 'text/x-php',
    ]))->toThrow(ValidationException::class);

    $output['files'][0]['content'] = 'body { color: #29322c; background: #f7f8f6; } main { max-width: 72rem; margin: 0 auto; padding: 2rem; }';
    $output['files'][0]['path'] = '../outside.css';

    expect(fn () => $validator->validate($output, [
        'name' => 'resources/views/attendance/index.blade.php',
        'media_type' => 'text/x-php',
    ]))->toThrow(ValidationException::class);
});

it('records provider failures explicitly on the task and work plan', function () {
    $provider = new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            throw new AiProviderException(
                'Ollama is offline.',
                AiProviderException::CONNECTION_FAILED,
                model: 'qwen3:4b',
            );
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation();
    $workPlan = $conversation->workPlans()->create([
        'plan' => orchestrationPlanPayload(),
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/approve")->assertOk();
    $task = $workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail();

    Queue::pushed(RunWorkPlanTaskJob::class)
        ->first()
        ->handle(
            $provider,
            app(AgentRegistry::class),
            app(AgentTaskOutputValidator::class),
        );

    expect($task->refresh()->status)->toBe('failed')
        ->and($task->error_type)->toBe(AiProviderException::CONNECTION_FAILED)
        ->and($task->error_message)->toContain('Tidak dapat terhubung ke Ollama')
        ->and($workPlan->refresh()->status)->toBe('failed')
        ->and($workPlan->error_type)->toBe(AiProviderException::CONNECTION_FAILED)
        ->and($workPlan->error_message)->not->toBeEmpty()
        ->and($workPlan->tasks()->where('status', 'blocked')->count())->toBe(1);
});

it('marks a task failed when its structured JSON output is invalid', function () {
    $provider = new class extends FakeAiProvider
    {
        public int $generationCount = 0;

        public function generate(string $prompt, array $options = []): array
        {
            $this->generationCount++;

            return [
                'content' => 'not JSON',
                'model' => 'qwen3:4b',
                'raw' => ['response' => 'not JSON'],
            ];
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation();
    $workPlan = $conversation->workPlans()->create([
        'plan' => orchestrationPlanPayload(),
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/approve")->assertOk();
    $task = $workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail();

    Queue::pushed(RunWorkPlanTaskJob::class)
        ->first()
        ->handle(
            $provider,
            app(AgentRegistry::class),
            app(AgentTaskOutputValidator::class),
        );

    expect($task->refresh()->status)->toBe('failed')
        ->and($task->error_type)->toBe(AiProviderException::INVALID_JSON)
        ->and($task->error_message)->toContain('JSON task yang tidak valid')
        ->and($workPlan->refresh()->status)->toBe('failed')
        ->and($provider->generationCount)->toBe(3)
        ->and($task->artifact_payload)->toBeNull();
});

it('does not store a report when Atlas returns reasoning instead of JSON bullets', function () {
    $provider = new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            return [
                'content' => 'Okay, let me think through this carefully.',
                'model' => 'qwen3:4b',
                'raw' => ['response' => 'Okay, let me think through this carefully.'],
            ];
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Membuat demo.',
            'requirements' => [],
        ],
        'status' => 'summarizing',
    ]);

    (new GenerateWorkPlanReportJob($workPlan->id))->handle($provider, app(AgentRegistry::class));

    expect($workPlan->refresh()->status)->toBe('failed')
        ->and($workPlan->report)->toBeNull()
        ->and($workPlan->error_type)->toBe(AiProviderException::INVALID_JSON);
});

it('does not store a report that omits assumptions and limitations', function () {
    $provider = new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            $content = json_encode([
                'bullets' => [
                    'Nova menyelesaikan brief kebutuhan dan UX; file nova-brief.txt tersedia.',
                    'Pixel menyusun arahan visual minimalis; file design-notes.txt tersedia.',
                    'Ledger merangkum aturan absensi; file attendance-rules.txt tersedia.',
                    'Cipher membuat implementasi; file index.html tersedia untuk preview.',
                    'Sentinel, Grace, dan Atlas menyiapkan review, panduan, serta integrasi.',
                ],
            ], JSON_THROW_ON_ERROR);

            return [
                'content' => $content,
                'model' => 'qwen3:4b',
                'raw' => ['response' => $content],
            ];
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Membuat demo.',
            'requirements' => [],
        ],
        'status' => 'summarizing',
    ]);

    (new GenerateWorkPlanReportJob($workPlan->id))->handle($provider, app(AgentRegistry::class));

    expect($workPlan->refresh()->status)->toBe('failed')
        ->and($workPlan->report)->toBeNull()
        ->and($workPlan->error_type)->toBe(AiProviderException::INVALID_RESPONSE);
});

it('does not store a report that omits an assigned agent', function () {
    $provider = new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            $content = json_encode([
                'bullets' => [
                    'Nova menyelesaikan brief kebutuhan dan UX; file nova-brief.txt tersedia.',
                    'Pixel menyusun arahan visual minimalis; file design-notes.txt tersedia.',
                    'Ledger merangkum aturan absensi; file attendance-rules.txt tersedia.',
                    'Sentinel, Grace, dan Atlas menyiapkan review, panduan, serta integrasi.',
                    'Asumsi/keterbatasan: data hanya tersedia sebagai payload lokal untuk preview dan unduh.',
                ],
            ], JSON_THROW_ON_ERROR);

            return [
                'content' => $content,
                'model' => 'qwen3:4b',
                'raw' => ['response' => $content],
            ];
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Membuat demo.',
            'requirements' => [],
        ],
        'status' => 'summarizing',
    ]);
    $workPlan->tasks()->create([
        'task_key' => 'build-page',
        'title' => 'Membuat halaman absensi',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
    ]);

    (new GenerateWorkPlanReportJob($workPlan->id))->handle($provider, app(AgentRegistry::class));

    expect($workPlan->refresh()->status)->toBe('failed')
        ->and($workPlan->report)->toBeNull()
        ->and($workPlan->error_type)->toBe(AiProviderException::INVALID_RESPONSE);
});

it('keeps queue visibility beyond the worst-case AI job execution time', function () {
    $job = new RunWorkPlanTaskJob(1);

    expect(config('queue.connections.database.retry_after'))
        ->toBeGreaterThan($job->timeout * $job->tries + max($job->backoff));
});
