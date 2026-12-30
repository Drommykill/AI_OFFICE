<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\FakeAiProvider;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

it('lists Atlas work plans as projects without exposing artifact contents', function () {
    $conversation = createWorkspaceConversation([
        'agent_role' => 'atlas',
        'title' => 'Website sederhana',
    ]);

    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Membuat website sederhana',
            'requirements' => ['Responsif'],
            'tasks' => [],
            'expected_outputs' => ['Halaman HTML'],
            'acceptance_criteria' => ['Dapat diunduh'],
        ],
        'report' => 'Laporan kolaborasi Atlas dan tim.',
        'status' => 'completed',
    ]);

    $workPlan->tasks()->create([
        'task_key' => 'build-page',
        'title' => 'Membuat halaman',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Halaman utama selesai.',
        'result_payload' => [
            'evidence' => ['Struktur HTML tersedia.'],
            'assumptions' => ['Situs belum memerlukan backend.'],
            'model' => 'qwen2.5-coder:1.5b',
        ],
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => '<h1>Halo</h1>',
        ],
    ]);

    createWorkspaceConversation([
        'agent_role' => 'nova',
        'title' => 'Percakapan riset',
    ]);

    $this->get('/projects')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('projects')
            ->has('projects', 1)
            ->where('projects.0.title', 'Membuat website sederhana')
            ->where('projects.0.tasks.0.assigned_agent', 'cipher')
            ->where('projects.0.tasks.0.artifact.name', 'index.html')
            ->where('projects.0.tasks.0.artifact.assigned_agent', 'cipher')
            ->where('projects.0.tasks.0.evidence.0', 'Struktur HTML tersedia.')
            ->where('projects.0.report', 'Laporan kolaborasi Atlas dan tim.')
            ->where('projects.0.delete_url', route('work-plans.destroy', $workPlan))
            ->missing('projects.0.tasks.0.artifact.content')
            ->where('pagination.total', 1)
        );
});

it('hides invalid completed artifacts and exposes a repair action', function () {
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Membuat website absensi',
            'requirements' => ['Fitur check-in dan check-out dengan riwayat absensi.'],
            'tasks' => [[
                'id' => 'build-page',
                'title' => 'Membuat halaman absensi',
                'assigned_role' => 'cipher',
                'depends_on' => [],
            ]],
            'expected_outputs' => ['index.html'],
            'acceptance_criteria' => ['Filter tanggal dan penyimpanan localStorage demo lokal.'],
        ],
        'status' => 'completed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'build-page',
        'title' => 'Membuat halaman absensi',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'File dibuat.',
        'result_payload' => ['evidence' => [], 'assumptions' => []],
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => '<!doctype html><html><body>Kode akan disisipkan di sini.'
                .str_repeat('x', 520)
                .'</body></html>',
        ],
    ]);

    $this->get('/projects')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('projects.0.retry_required', true)
            ->where('projects.0.retry_url', route('work-plans.retry', $workPlan))
            ->where('projects.0.tasks.0.artifact', null)
            ->where('projects.0.tasks.0.artifact_error', fn (string $error): bool => $error !== '')
        );

    $this->getJson("/projects/artifacts/{$task->id}/preview")->assertNotFound();
    $this->get("/projects/artifacts/{$task->id}/download")->assertNotFound();
});

it('rejects descriptive text disguised as a video and offers a real render action', function () {
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Produksi video animasi',
            'requirements' => [],
            'tasks' => [
                [
                    'id' => 'prepare',
                    'title' => 'Menyiapkan ide',
                    'assigned_role' => 'atlas',
                    'depends_on' => [],
                ],
                [
                    'id' => 'render-video',
                    'title' => 'Menggabungkan aset visual dan audio',
                    'assigned_role' => 'cipher',
                    'depends_on' => ['prepare'],
                ],
            ],
            'expected_outputs' => ['Video animasi final dalam format MP4'],
            'acceptance_criteria' => [],
        ],
        'status' => 'completed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'render-video',
        'title' => 'Menggabungkan aset visual dan audio',
        'assigned_agent' => 'cipher',
        'depends_on' => ['prepare'],
        'status' => 'completed',
        'output_summary' => 'Video sudah selesai dibuat.',
        'result_payload' => ['evidence' => [], 'assumptions' => []],
        'artifact_payload' => [
            'name' => 'output.mp4',
            'media_type' => 'video/mp4',
            'content' => 'File video animasi telah dihasilkan dengan alur cerita yang jelas dan visual konsisten. '
                .'Video berdurasi 2 menit 30 detik dan telah melalui proses QA untuk memastikan kualitas.',
        ],
    ]);

    $this->get('/projects')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('projects.0.tasks.0.artifact', null)
            ->where('projects.0.tasks.0.artifact_error', fn (string $error): bool => $error !== '')
            ->where(
                'projects.0.tasks.0.video_render_url',
                route('projects.artifacts.render-video', $task),
            )
        );

    $this->getJson("/projects/artifacts/{$task->id}/preview")->assertNotFound();
    $this->get("/projects/artifacts/{$task->id}/download")->assertNotFound();
});

it('stores a rendered MP4 only after validating its container and downloads binary bytes', function () {
    Storage::fake('artifacts');

    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Render video animasi',
            'requirements' => [],
            'tasks' => [
                [
                    'id' => 'render-video',
                    'title' => 'Menggabungkan aset visual dan audio',
                    'assigned_role' => 'cipher',
                    'depends_on' => [],
                ],
            ],
            'expected_outputs' => ['output.mp4'],
            'acceptance_criteria' => [],
        ],
        'status' => 'completed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'render-video',
        'title' => 'Menggabungkan aset visual dan audio',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Video animasi valid telah dirender.',
        'result_payload' => [
            'evidence' => ['Container MP4 valid'],
            'assumptions' => [],
            'model' => 'Canvas MediaRecorder',
        ],
        'artifact_payload' => [
            'name' => 'output.mp4',
            'media_type' => 'video/mp4',
            'content' => 'not a video yet',
        ],
    ]);
    $video = pack('N', 20).'ftypisom'.pack('N', 0x200).'isom'
        .pack('N', 73).'mdat'.str_repeat("\0", 60)."\0\0".base64_decode('tbd/', true)
        .pack('N', 8).'moov';
    expect(base64_encode($video))->toContain('tbd/');
    $route = route('projects.artifacts.render-video', $task);

    $this->call(
        'POST',
        $route,
        [],
        [],
        [],
        ['CONTENT_TYPE' => 'video/mp4'],
        'this is only text, not an MP4',
    )->assertUnprocessable();

    expect($task->refresh()->artifact_payload['content'])->toBe('not a video yet');

    $this->call(
        'POST',
        $route,
        [],
        [],
        [],
        ['CONTENT_TYPE' => 'video/mp4'],
        $video,
    )
        ->assertOk()
        ->assertJsonPath('data.name', 'output.mp4')
        ->assertJsonPath('data.media_type', 'video/mp4')
        ->assertJsonPath('data.size_bytes', strlen($video));

    $storedArtifact = $task->refresh()->artifact_payload;

    expect($storedArtifact['content'] ?? null)->toBeNull()
        ->and($storedArtifact['size_bytes'])->toBe(strlen($video))
        ->and($storedArtifact['storage_path'])->toStartWith('projects/artifacts/');

    Storage::disk('artifacts')->assertExists($storedArtifact['storage_path']);
    expect(Storage::disk('artifacts')->get($storedArtifact['storage_path']))->toBe($video);

    $this->get('/projects')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('projects.0.tasks.0.artifact.name', 'output.mp4')
            ->where('projects.0.tasks.0.artifact_error', null)
            ->where(
                'projects.0.tasks.0.video_render_url',
                route('projects.artifacts.render-video', $task),
            )
        );

    $this->getJson("/projects/artifacts/{$task->id}/preview")
        ->assertOk()
        ->assertJsonPath('data.content', base64_encode($video));

    $download = $this->get("/projects/artifacts/{$task->id}/download")
        ->assertOk()
        ->assertHeader('content-type', 'video/mp4');

    expect($download->streamedContent())->toBe($video);
});

it('removes privately stored video files when deleting their project', function () {
    Storage::fake('artifacts');

    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => null,
        'status' => 'completed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'render-video',
        'title' => 'Menggabungkan aset visual dan audio',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => 'output.mp4',
            'media_type' => 'video/mp4',
            'storage_path' => "projects/artifacts/{$workPlan->id}/placeholder.mp4",
        ],
    ]);
    $storagePath = "projects/artifacts/{$workPlan->id}/{$task->id}/video.mp4";
    Storage::disk('artifacts')->put($storagePath, 'video bytes');

    $this->delete(route('work-plans.destroy', $workPlan))
        ->assertOk()
        ->assertJsonPath('data.id', $workPlan->id);

    Storage::disk('artifacts')->assertMissing($storagePath);
});

it('previews local source files and downloads a project task as a zip folder', function () {
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Membuat aplikasi absensi',
            'requirements' => [],
            'tasks' => [[
                'id' => 'build-page',
                'title' => 'Membuat aplikasi',
                'assigned_role' => 'cipher',
                'depends_on' => [],
            ]],
            'expected_outputs' => ['index.html'],
            'acceptance_criteria' => [],
        ],
        'status' => 'completed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'build-page',
        'title' => 'Membuat aplikasi',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Halaman dan aset selesai.',
        'result_payload' => ['evidence' => [], 'assumptions' => []],
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => '<!doctype html><html><head><link rel="stylesheet" href="resources/css/app.css">'
                .'<script src="resources/js/app.js"></script></head><body><main>Absensi</main>'
                .str_repeat(' ', 1900)
                .'</body></html>',
            'files' => [
                [
                    'path' => 'resources/css/app.css',
                    'media_type' => 'text/css',
                    'content' => 'body { color: #29322c; background: #f7f8f6; } main { max-width: 72rem; margin: 0 auto; padding: 2rem; }',
                ],
                [
                    'path' => 'resources/js/app.js',
                    'media_type' => 'text/javascript',
                    'content' => 'document.body.dataset.ready = "true"; document.querySelectorAll("[data-action]").forEach((button) => button.addEventListener("click", () => button.classList.toggle("active")));',
                ],
            ],
        ],
    ]);

    $this->get('/projects')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('projects.0.tasks.0.additional_artifacts.0.path', 'resources/css/app.css')
            ->where('projects.0.tasks.0.additional_artifacts.1.path', 'resources/js/app.js')
            ->where(
                'projects.0.tasks.0.additional_artifacts.0.preview_url',
                route('projects.artifacts.preview', [
                    'task' => $task,
                    'path' => 'resources/css/app.css',
                ]),
            )
            ->where('projects.0.tasks.0.archive_url', route('projects.artifacts.archive', $task))
        );

    $this->getJson("/projects/artifacts/{$task->id}/preview?path=resources%2Fcss%2Fapp.css")
        ->assertOk()
        ->assertJsonPath('data.path', 'resources/css/app.css')
        ->assertJsonPath(
            'data.content',
            'body { color: #29322c; background: #f7f8f6; } main { max-width: 72rem; margin: 0 auto; padding: 2rem; }',
        );

    $response = $this->get(route('projects.artifacts.archive', $task))
        ->assertOk()
        ->assertHeader('content-type', 'application/zip');
    $archivePath = tempnam(sys_get_temp_dir(), 'atlas-test-');
    file_put_contents($archivePath, $response->streamedContent());
    $archive = new ZipArchive;

    expect($archive->open($archivePath))->toBeTrue()
        ->and($archive->getNameIndex(0))->toBe('index.html')
        ->and($archive->getNameIndex(1))->toBe('resources/css/app.css')
        ->and($archive->getNameIndex(2))->toBe('resources/js/app.js');

    $archive->close();
    unlink($archivePath);
});

it('previews an Atlas artifact without returning it in the Projects page props', function () {
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => null,
        'status' => 'completed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'build-page',
        'title' => 'Membuat halaman',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => '<h1>Halo</h1>',
        ],
    ]);

    $this->getJson("/projects/artifacts/{$task->id}/preview")
        ->assertOk()
        ->assertHeader('cache-control', 'no-store, private')
        ->assertJsonPath('data.name', 'index.html')
        ->assertJsonPath('data.media_type', 'text/html')
        ->assertJsonPath('data.content', '<h1>Halo</h1>')
        ->assertJsonPath('data.assigned_agent', 'cipher');
});

it('returns a candidate artifact revision without overwriting the original', function () {
    $provider = new class extends FakeAiProvider
    {
        /**
         * @var array<string, mixed>
         */
        public array $optionsSeen = [];

        public string $promptSeen = '';

        public string $revisionContent = '';

        public function generate(string $prompt, array $options = []): array
        {
            $this->promptSeen = $prompt;
            $this->optionsSeen = $options;
            $responseContent = json_encode([
                'content' => $this->revisionContent,
            ], JSON_THROW_ON_ERROR);

            return [
                'content' => $responseContent,
                'model' => 'qwen3:4b',
                'raw' => ['response' => $responseContent],
            ];
        }
    };
    $provider->revisionContent = '<!doctype html><html lang="id"><head><title>Presensi terbaru</title></head>'
        .'<body><h1>Presensi terbaru</h1>'.str_repeat('<p>Konten hasil revisi yang dapat ditinjau.</p>', 60)
        .'</body></html>';
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => null,
        'status' => 'completed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'build-page',
        'title' => 'Membuat halaman',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => '<h1>Presensi</h1>',
        ],
    ]);

    $this->postJson("/projects/artifacts/{$task->id}/revise", [
        'agent_role' => 'cipher',
        'instruction' => 'Perbarui judul halaman.',
        'content' => '<h1>Presensi</h1>',
    ])
        ->assertOk()
        ->assertHeader('cache-control', 'no-store, private')
        ->assertJsonPath('data.content', $provider->revisionContent)
        ->assertJsonPath('data.agent_role', 'cipher')
        ->assertJsonPath('data.model', 'qwen3:4b');

    expect($provider->promptSeen)
        ->toContain('Perbarui judul halaman.')
        ->toContain('<h1>Presensi</h1>')
        ->and($provider->optionsSeen['model'])
        ->toBe(app(AgentRegistry::class)->get('cipher')['model'])
        ->and($provider->optionsSeen['options']['num_predict'])->toBe(4096)
        ->and($provider->optionsSeen['format']['properties']['content']['type'])->toBe('string')
        ->and($provider->optionsSeen['think'])->toBeFalse()
        ->and($task->refresh()->artifact_payload['content'])->toBe('<h1>Presensi</h1>');
});

it('rejects unstructured thinking text instead of returning it as an HTML revision', function () {
    $provider = new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            $content = json_encode([
                'content' => 'Okay, let me think through this carefully. '
                    .'<html><body>'.str_repeat('<p>Draft text.</p>', 120).'</body></html>',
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
        'plan' => null,
        'status' => 'completed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'build-page',
        'title' => 'Membuat halaman',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => '<h1>Presensi</h1>',
        ],
    ]);

    $this->postJson("/projects/artifacts/{$task->id}/revise", [
        'agent_role' => 'cipher',
        'instruction' => 'Rapikan isi file.',
        'content' => '<h1>Presensi</h1>',
    ])
        ->assertUnprocessable()
        ->assertJsonPath('error_type', AiProviderException::INVALID_RESPONSE)
        ->assertJsonMissingPath('data.content');
});

it('downloads an Atlas artifact as a safe attachment', function () {
    $conversation = createWorkspaceConversation([
        'agent_role' => 'atlas',
    ]);

    $workPlan = $conversation->workPlans()->create([
        'plan' => null,
        'status' => 'completed',
    ]);

    $task = $workPlan->tasks()->create([
        'task_key' => 'build-page',
        'title' => 'Membuat halaman',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => '..\\private\\index.html',
            'media_type' => 'text/html',
            'content' => '<h1>Halo</h1>',
        ],
    ]);

    $response = $this->get("/projects/artifacts/{$task->id}/download")
        ->assertOk()
        ->assertHeader('content-type', 'text/html; charset=utf-8')
        ->assertHeader('x-content-type-options', 'nosniff');

    expect($response->headers->get('content-disposition'))
        ->toContain('attachment')
        ->toContain('index.html')
        ->and($response->streamedContent())
        ->toBe('<h1>Halo</h1>');
});

it('does not download artifacts outside Atlas projects or with invalid media types', function () {
    $conversation = createWorkspaceConversation([
        'agent_role' => 'nova',
    ]);

    $workPlan = $conversation->workPlans()->create([
        'plan' => null,
        'status' => 'completed',
    ]);

    $task = $workPlan->tasks()->create([
        'task_key' => 'private-file',
        'title' => 'Private file',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => '<h1>Private</h1>',
        ],
    ]);

    $this->get("/projects/artifacts/{$task->id}/download")->assertNotFound();

    $atlasConversation = createWorkspaceConversation([
        'agent_role' => 'atlas',
    ]);
    $atlasPlan = $atlasConversation->workPlans()->create([
        'plan' => null,
        'status' => 'completed',
    ]);
    $invalidTask = $atlasPlan->tasks()->create([
        'task_key' => 'invalid-file',
        'title' => 'Invalid file',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => "text/html\r\nX-Injected: yes",
            'content' => '<h1>Invalid</h1>',
        ],
    ]);

    $this->get("/projects/artifacts/{$invalidTask->id}/download")->assertNotFound();
    $this->getJson("/projects/artifacts/{$invalidTask->id}/preview")->assertNotFound();
    $this->postJson("/projects/artifacts/{$invalidTask->id}/revise", [
        'agent_role' => 'atlas',
        'instruction' => 'Perbaiki file ini.',
        'content' => 'Isi file.',
    ])->assertNotFound();
});
