<?php

namespace App\Http\Controllers;

use App\Jobs\GenerateAtlasWorkPlanJob;
use App\Models\Conversation;
use App\Models\WorkPlan;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class WorkPlanController extends Controller
{
    public function index(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        return response()->json([
            'data' => $conversation->workPlans()->latest('id')->get(),
        ]);
    }

    public function show(WorkPlan $workPlan): JsonResponse
    {
        abort_unless($workPlan->conversation?->agent_role === 'atlas', 404);

        return response()->json([
            'data' => $workPlan,
        ]);
    }

    public function store(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        $workPlan = DB::transaction(function () use ($conversation): WorkPlan {
            $workPlan = $conversation->workPlans()->create([
                'plan' => null,
                'status' => 'pending',
            ]);

            GenerateAtlasWorkPlanJob::dispatch($workPlan->getKey())
                ->onConnection('database')
                ->afterCommit();

            return $workPlan;
        });

        return response()->json(['data' => $workPlan], 202);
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
