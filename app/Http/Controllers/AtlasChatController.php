<?php

namespace App\Http\Controllers;

use App\Http\Resources\ConversationResource;
use App\Http\Resources\MessageResource;
use App\Jobs\GenerateAtlasReplyJob;
use App\Jobs\GenerateConversationTitleJob;
use App\Models\Conversation;
use App\Models\Message;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class AtlasChatController extends Controller
{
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

    public function showTitle(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        return response()->json([
            'data' => [
                'id' => $conversation->getKey(),
                'title' => $conversation->title,
                'title_status' => $conversation->title_status,
            ],
        ]);
    }

    public function requestTitle(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        $titleStatus = DB::transaction(function () use ($conversation): string {
            $conversation = Conversation::query()
                ->lockForUpdate()
                ->whereKey($conversation->getKey())
                ->firstOrFail();

            if (
                ! GenerateConversationTitleJob::needsTitle($conversation->title)
                || ! $conversation->messages()->exists()
            ) {
                return $conversation->title_status;
            }

            if ($conversation->title_status !== 'pending') {
                $conversation->update(['title_status' => 'pending']);

                GenerateConversationTitleJob::dispatch($conversation->getKey())
                    ->onConnection('database')
                    ->afterCommit();
            }

            return 'pending';
        });

        return response()->json([
            'data' => [
                'id' => $conversation->getKey(),
                'title' => $conversation->title,
                'title_status' => $titleStatus,
            ],
        ], $titleStatus === 'pending' ? 202 : 200);
    }

    public function destroy(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        DB::transaction(function () use ($conversation): void {
            $conversation = Conversation::query()
                ->lockForUpdate()
                ->whereKey($conversation->getKey())
                ->firstOrFail();

            $conversation->delete();
        });

        return response()->json(['data' => ['deleted' => true]]);
    }

    public function storeMessage(Request $request, Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        /** @var array{content: string} $validated */
        $validated = $request->validate([
            'content' => ['required', 'string', 'max:4000'],
        ]);

        $directorMessage = DB::transaction(function () use ($conversation, $validated): Message {
            $conversation = Conversation::query()
                ->lockForUpdate()
                ->whereKey($conversation->getKey())
                ->firstOrFail();

            $message = $conversation->messages()->create([
                'sender_type' => 'director',
                'agent_role' => 'atlas',
                'role' => 'user',
                'content' => $validated['content'],
                'status' => 'pending',
            ]);

            GenerateAtlasReplyJob::dispatch($message->getKey())
                ->onConnection('database')
                ->afterCommit();

            if (
                GenerateConversationTitleJob::needsTitle($conversation->title)
                && $conversation->title_status !== 'pending'
            ) {
                $conversation->update(['title_status' => 'pending']);

                GenerateConversationTitleJob::dispatch($conversation->getKey())
                    ->onConnection('database')
                    ->afterCommit();
            }

            return $message;
        });

        return response()->json([
            'data' => (new MessageResource($directorMessage))->resolve($request),
        ], 202);
    }

    public function showMessage(
        Request $request,
        Conversation $conversation,
        Message $message,
    ): JsonResponse {
        $this->ensureAtlasConversation($conversation);
        abort_unless($message->conversation_id === $conversation->id, 404);

        $message->load('reply');

        return response()->json([
            'data' => [
                'message' => (new MessageResource($message))->resolve($request),
                'reply' => $message->reply === null
                    ? null
                    : (new MessageResource($message->reply))->resolve($request),
            ],
        ]);
    }

    private function ensureAtlasConversation(Conversation $conversation): void
    {
        abort_unless($conversation->agent_role === 'atlas', 404);
    }
}
