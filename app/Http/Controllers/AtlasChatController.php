<?php

namespace App\Http\Controllers;

use App\Http\Resources\ConversationResource;
use App\Http\Resources\MessageResource;
use App\Jobs\GenerateAtlasReplyJob;
use App\Jobs\GenerateConversationTitleJob;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Ai\AgentRegistry;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AtlasChatController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'agent_role' => ['sometimes', 'string', Rule::in(AgentRegistry::keys())],
        ]);

        $conversations = $this->workspaceFor($request)->conversations()
            ->where('agent_role', $validated['agent_role'] ?? 'atlas')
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
            'agent_role' => ['sometimes', 'string', Rule::in(AgentRegistry::keys())],
        ]);

        $conversation = $this->workspaceFor($request)->conversations()->create([
            'title' => $validated['title'] ?? null,
            'agent_role' => $validated['agent_role'] ?? 'atlas',
        ]);

        return response()->json([
            'data' => (new ConversationResource($conversation->refresh()->load('messages')))->resolve($request),
        ], 201);
    }

    public function show(Request $request, Conversation $conversation): ConversationResource
    {
        $conversation = $this->conversationForUser($request, $conversation);

        $conversation->load([
            'messages' => static function (Relation $messages): void {
                $messages->orderBy('created_at')->orderBy('id');
            },
        ]);

        return new ConversationResource($conversation);
    }

    public function showTitle(Request $request, Conversation $conversation): JsonResponse
    {
        $conversation = $this->conversationForUser($request, $conversation);

        return response()->json([
            'data' => [
                'id' => $conversation->getKey(),
                'title' => $conversation->title,
                'title_status' => $conversation->title_status,
            ],
        ]);
    }

    public function requestTitle(Request $request, Conversation $conversation): JsonResponse
    {
        $conversation = $this->conversationForUser($request, $conversation);
        $workspace = $this->workspaceFor($request);

        $titleStatus = DB::transaction(function () use ($conversation, $workspace): string {
            $conversation = $workspace->conversations()
                ->lockForUpdate()
                ->whereKey($conversation->getKey())
                ->firstOrFail();

            if (
                ! GenerateConversationTitleJob::needsTitle($conversation->title)
                || ! $conversation->messages()->exists()
            ) {
                return $conversation->title_status;
            }

            if (! in_array($conversation->title_status, ['pending', 'processing'], true)) {
                $conversation->update(['title_status' => 'pending']);

                GenerateConversationTitleJob::dispatch($conversation->getKey())
                    ->onConnection('database')
                    ->afterCommit();

                return 'pending';
            }

            return $conversation->title_status;
        });

        return response()->json([
            'data' => [
                'id' => $conversation->getKey(),
                'title' => $conversation->title,
                'title_status' => $titleStatus,
            ],
        ], in_array($titleStatus, ['pending', 'processing'], true) ? 202 : 200);
    }

    public function destroy(Request $request, Conversation $conversation): JsonResponse
    {
        $conversation = $this->conversationForUser($request, $conversation);
        $workspace = $this->workspaceFor($request);

        DB::transaction(function () use ($conversation, $workspace): void {
            $conversation = $workspace->conversations()
                ->lockForUpdate()
                ->whereKey($conversation->getKey())
                ->firstOrFail();

            $conversation->delete();
        });

        return response()->json(['data' => ['deleted' => true]]);
    }

    public function storeMessage(Request $request, Conversation $conversation): JsonResponse
    {
        $conversation = $this->conversationForUser($request, $conversation);
        $workspace = $this->workspaceFor($request);

        /** @var array{content: string} $validated */
        $validated = $request->validate([
            'content' => ['required', 'string', 'max:4000'],
        ]);

        $directorMessage = DB::transaction(function () use ($conversation, $validated, $workspace): Message {
            $conversation = $workspace->conversations()
                ->lockForUpdate()
                ->whereKey($conversation->getKey())
                ->firstOrFail();

            $message = $conversation->messages()->create([
                'sender_type' => 'director',
                'agent_role' => $conversation->agent_role,
                'role' => 'user',
                'content' => $validated['content'],
                'status' => 'pending',
            ]);

            GenerateAtlasReplyJob::dispatch($message->getKey())
                ->onConnection('database')
                ->onQueue('chat')
                ->afterCommit();

            if (
                GenerateConversationTitleJob::needsTitle($conversation->title)
                && ! in_array($conversation->title_status, ['pending', 'processing'], true)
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
        $conversation = $this->conversationForUser($request, $conversation);
        $message = $conversation->messages()->whereKey($message->getKey())->firstOrFail();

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

    private function ensureAgentConversation(Conversation $conversation): void
    {
        abort_unless(in_array($conversation->agent_role, AgentRegistry::keys(), true), 404);
    }

    private function conversationForUser(Request $request, Conversation $conversation): Conversation
    {
        $conversation = $this->workspaceFor($request)->conversations()
            ->whereKey($conversation->getKey())
            ->firstOrFail();

        $this->ensureAgentConversation($conversation);

        return $conversation;
    }
}
