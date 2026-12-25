<?php

namespace App\Http\Controllers;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Http\Resources\ConversationResource;
use App\Http\Resources\MessageResource;
use App\Models\Conversation;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

class AtlasChatController extends Controller
{
    public function __construct(private readonly AiProviderInterface $aiProvider) {}

    public function index(): AnonymousResourceCollection
    {
        $conversations = Conversation::query()
            ->where('agent_role', 'atlas')
            ->with([
                'messages' => static function (Relation $messages): void {
                    $messages->orderBy('created_at')->orderBy('id');
                },
            ])
            ->orderByDesc('id')
            ->get();

        return ConversationResource::collection($conversations);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
        ]);

        $conversation = Conversation::query()->create([
            'title' => $validated['title'] ?? null,
            'agent_role' => 'atlas',
        ]);

        return response()->json([
            'data' => (new ConversationResource($conversation->refresh()->load('messages')))->resolve($request),
        ], 201);
    }

    public function show(Conversation $conversation): ConversationResource
    {
        $this->ensureAtlasConversation($conversation);

        $conversation->load([
            'messages' => static function (Relation $messages): void {
                $messages->orderBy('created_at')->orderBy('id');
            },
        ]);

        return new ConversationResource($conversation);
    }

    public function storeMessage(Request $request, Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        /** @var array{content: string} $validated */
        $validated = $request->validate([
            'content' => ['required', 'string', 'max:4000'],
        ]);

        $directorMessage = $conversation->messages()->create([
            'sender_type' => 'director',
            'agent_role' => 'atlas',
            'role' => 'user',
            'content' => $validated['content'],
        ]);

        try {
            $reply = $this->aiProvider->generate($validated['content'], [
                'system' => 'Kamu adalah Atlas, Manager AI Virtual Office. Jawab selalu dalam Bahasa Indonesia yang jelas, ringkas, profesional, dan membantu. Bantu Director mengoordinasikan pekerjaan tim virtual. Jika perlu, ajukan pertanyaan klarifikasi dan jangan mengarang informasi yang tidak tersedia.',
            ]);
        } catch (AiProviderException $exception) {
            Log::warning('Atlas chat provider failed to generate a reply.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $exception->model ?? config('ai.ollama.models.atlas'),
                'error_type' => $exception->errorType,
                'conversation_id' => $conversation->getKey(),
            ]);

            return response()->json([
                'message' => $exception->publicMessage().' Pesan Anda tersimpan; silakan coba lagi.',
                'error_type' => $exception->errorType,
            ], $exception->responseStatus());
        }

        $atlasMessage = $conversation->messages()->create([
            'sender_type' => 'agent',
            'agent_role' => 'atlas',
            'role' => 'assistant',
            'content' => $reply['content'],
            'metadata' => ['model' => $reply['model']],
        ]);

        return response()->json([
            'data' => [
                'director_message' => (new MessageResource($directorMessage))->resolve($request),
                'atlas_message' => (new MessageResource($atlasMessage))->resolve($request),
            ],
        ]);
    }

    private function ensureAtlasConversation(Conversation $conversation): void
    {
        abort_unless($conversation->agent_role === 'atlas', 404);
    }
}
