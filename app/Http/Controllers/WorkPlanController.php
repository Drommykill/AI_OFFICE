<?php

namespace App\Http\Controllers;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\WorkPlan;
use App\Services\Ai\WorkPlanSchemaValidator;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use JsonException;

class WorkPlanController extends Controller
{
    public function __construct(
        private readonly AiProviderInterface $aiProvider,
        private readonly WorkPlanSchemaValidator $schemaValidator,
    ) {}

    public function index(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        return response()->json([
            'data' => $conversation->workPlans()->latest('id')->get(),
        ]);
    }

    public function store(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        $conversationContext = $conversation->messages()
            ->orderBy('id')
            ->get(['sender_type', 'content'])
            ->map(static fn (Message $message): string => "{$message->sender_type}: {$message->content}")
            ->implode("\n");

        $systemPrompt = 'Kamu adalah Atlas, Manager AI Virtual Office. Susun work plan dalam Bahasa Indonesia. Keluarkan hanya satu objek JSON valid sesuai skema yang diminta, tanpa markdown atau teks tambahan. Work plan hanya untuk ditinjau dan disetujui; jangan mengeksekusi tugas, mengubah file atau kode, atau memicu tindakan apa pun.';
        $prompt = implode("\n", [
            'Buat work plan yang jelas dan dapat ditinjau berdasarkan konteks percakapan berikut.',
            'Objek JSON wajib memiliki key: objective, requirements, tasks, expected_outputs, acceptance_criteria.',
            'Setiap item tasks wajib memiliki id, title, assigned_role, depends_on.',
            'assigned_role harus salah satu dari: atlas, nova, cipher, pixel, ledger, sentinel, grace.',
            'depends_on harus berisi id task yang menjadi prasyarat, atau array kosong.',
            'Jangan menambahkan key lain dan jangan membuat dependensi yang tidak valid.',
            'Konteks percakapan:',
            $conversationContext === '' ? '(Belum ada pesan.)' : $conversationContext,
        ]);

        try {
            $response = $this->aiProvider->generate($prompt, [
                'format' => 'json',
                'system' => $systemPrompt,
            ]);
        } catch (AiProviderException $exception) {
            Log::warning('Atlas failed to generate a work plan.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $exception->model ?? config('ai.ollama.models.atlas'),
                'error_type' => $exception->errorType,
                'conversation_id' => $conversation->getKey(),
            ]);

            return response()->json([
                'message' => $exception->publicMessage(),
                'error_type' => $exception->errorType,
                'errors' => [
                    'provider' => ['Penyedia AI tidak dapat memproses permintaan saat ini.'],
                ],
            ], $exception->responseStatus());
        }

        try {
            $decodedPlan = json_decode(
                $response['content'],
                true,
                512,
                JSON_THROW_ON_ERROR,
            );
        } catch (JsonException) {
            Log::warning('Atlas generated invalid JSON for a work plan.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $response['model'],
                'error_type' => AiProviderException::INVALID_JSON,
                'conversation_id' => $conversation->getKey(),
            ]);

            return response()->json([
                'message' => 'Atlas menghasilkan JSON work plan yang tidak valid. Silakan buat ulang work plan.',
                'error_type' => AiProviderException::INVALID_JSON,
                'errors' => [
                    'plan' => ['Respons AI harus berupa objek JSON yang valid.'],
                ],
            ], 422);
        }

        try {
            $validatedPlan = $this->schemaValidator->validate($decodedPlan);
        } catch (ValidationException $exception) {
            Log::warning('Atlas generated a work plan with an invalid structure.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $response['model'],
                'error_type' => AiProviderException::INVALID_RESPONSE,
                'conversation_id' => $conversation->getKey(),
            ]);

            return response()->json([
                'message' => 'Work plan Atlas tidak memenuhi struktur yang diwajibkan.',
                'error_type' => AiProviderException::INVALID_RESPONSE,
                'errors' => $exception->errors(),
            ], 422);
        }

        $workPlan = $conversation->workPlans()->create([
            'plan' => $validatedPlan,
            'status' => 'draft',
        ]);

        return response()->json([
            'data' => $workPlan,
        ], 201);
    }

    public function approve(WorkPlan $workPlan): JsonResponse
    {
        if ($workPlan->status !== 'draft') {
            return $this->invalidTransition();
        }

        $workPlan->update([
            'status' => 'approved',
            'approved_at' => now(),
        ]);

        return response()->json([
            'data' => $workPlan->refresh(),
        ]);
    }

    public function reject(WorkPlan $workPlan): JsonResponse
    {
        if ($workPlan->status !== 'draft') {
            return $this->invalidTransition();
        }

        $workPlan->update([
            'status' => 'rejected',
            'approved_at' => null,
        ]);

        return response()->json([
            'data' => $workPlan->refresh(),
        ]);
    }

    private function ensureAtlasConversation(Conversation $conversation): void
    {
        abort_unless($conversation->agent_role === 'atlas', 404);
    }

    private function invalidTransition(): JsonResponse
    {
        return response()->json([
            'message' => 'Hanya work plan berstatus draft yang dapat disetujui atau ditolak.',
            'errors' => [
                'status' => ['Transisi status work plan tidak valid.'],
            ],
        ], 409);
    }
}
