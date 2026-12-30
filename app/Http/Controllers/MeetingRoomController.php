<?php

namespace App\Http\Controllers;

use App\Jobs\RunMeetingTurnJob;
use App\Models\Meeting;
use App\Services\Ai\AgentRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MeetingRoomController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $this->workspaceFor($request)->meetings()
                ->withCount('messages')
                ->latest('id')
                ->get(),
        ]);
    }

    public function show(Request $request, Meeting $meeting): JsonResponse
    {
        $meeting = $this->meetingForUser($request, $meeting);

        return response()->json([
            'data' => $meeting->load('messages'),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var array{objective: string} $validated */
        $validated = $request->validate([
            'objective' => ['required', 'string', 'min:5', 'max:4000'],
        ]);

        $workspace = $this->workspaceFor($request);
        $meeting = DB::transaction(function () use ($validated, $workspace): Meeting {
            $meeting = $workspace->meetings()->create([
                'title' => Str::limit('Rapat: '.Str::squish($validated['objective']), 100, '…'),
                'objective' => $validated['objective'],
                'status' => 'running',
                'metadata' => ['participants' => AgentRegistry::keys()],
            ]);

            $meeting->messages()->create([
                'round' => 0,
                'turn_order' => 0,
                'speaker_type' => 'director',
                'speaker_key' => 'director',
                'kind' => 'instruction',
                'status' => 'completed',
                'content' => $validated['objective'],
                'completed_at' => now(),
            ]);

            $firstMessageId = $this->createDiscussionCycle(
                $meeting,
                1,
                AgentRegistry::keys(),
            );

            RunMeetingTurnJob::dispatch($firstMessageId)
                ->onConnection('database')
                ->afterCommit();

            $meeting->setRelation('messages', $meeting->messages()->get());

            return $meeting;
        });

        return response()->json(['data' => $meeting], 202);
    }

    public function continue(Request $request, Meeting $meeting): JsonResponse
    {
        $workspace = $this->workspaceFor($request);
        $continuation = DB::transaction(function () use ($meeting, $workspace): ?Meeting {
            $meeting = $workspace->meetings()
                ->lockForUpdate()
                ->whereKey($meeting->getKey())
                ->firstOrFail();

            if ($meeting->status !== 'awaiting_director') {
                return null;
            }

            $firstRound = $meeting->rounds_completed + 1;
            $firstMessageId = $this->createDiscussionCycle(
                $meeting,
                $firstRound,
                AgentRegistry::keys(),
            );

            $meeting->update([
                'status' => 'running',
                'error_type' => null,
                'error_message' => null,
                'processing_at' => now(),
            ]);

            RunMeetingTurnJob::dispatch($firstMessageId)
                ->onConnection('database')
                ->afterCommit();

            $meeting->setRelation('messages', $meeting->messages()->get());

            return $meeting;
        });

        if ($continuation === null) {
            return $this->invalidTransition();
        }

        return response()->json(['data' => $continuation], 202);
    }

    public function retry(Request $request, Meeting $meeting): JsonResponse
    {
        $workspace = $this->workspaceFor($request);
        $retriedMeeting = DB::transaction(function () use ($meeting, $workspace): ?Meeting {
            $meeting = $workspace->meetings()
                ->lockForUpdate()
                ->whereKey($meeting->getKey())
                ->firstOrFail();

            if ($meeting->status !== 'failed') {
                return null;
            }

            $failedMessage = $meeting->messages()
                ->where('status', 'failed')
                ->orderBy('id')
                ->first();

            if ($failedMessage === null) {
                return null;
            }

            $meeting->messages()
                ->where('id', '>=', $failedMessage->getKey())
                ->whereIn('status', ['failed', 'cancelled'])
                ->update([
                    'status' => 'pending',
                    'error_type' => null,
                    'error_message' => null,
                    'processing_at' => null,
                    'completed_at' => null,
                ]);

            $meeting->update([
                'status' => 'running',
                'error_type' => null,
                'error_message' => null,
                'processing_at' => now(),
            ]);

            RunMeetingTurnJob::dispatch($failedMessage->getKey())
                ->onConnection('database')
                ->afterCommit();

            $meeting->setRelation('messages', $meeting->messages()->get());

            return $meeting;
        });

        if ($retriedMeeting === null) {
            return $this->invalidTransition();
        }

        return response()->json(['data' => $retriedMeeting], 202);
    }

    public function finish(Request $request, Meeting $meeting): JsonResponse
    {
        $workspace = $this->workspaceFor($request);
        $finishedMeeting = DB::transaction(function () use ($meeting, $workspace): ?Meeting {
            $meeting = $workspace->meetings()
                ->lockForUpdate()
                ->whereKey($meeting->getKey())
                ->firstOrFail();

            if (! in_array($meeting->status, ['running', 'awaiting_director'], true)) {
                return null;
            }

            $meeting->update([
                'status' => 'completed',
                'processing_at' => null,
            ]);

            $meeting->messages()
                ->whereIn('status', ['pending', 'processing'])
                ->update([
                    'status' => 'cancelled',
                    'error_message' => 'Rapat dihentikan oleh Director.',
                    'processing_at' => null,
                ]);

            $meeting->setRelation('messages', $meeting->messages()->get());

            return $meeting;
        });

        if ($finishedMeeting === null) {
            return $this->invalidTransition();
        }

        return response()->json(['data' => $finishedMeeting]);
    }

    public function destroy(Request $request, Meeting $meeting): JsonResponse
    {
        $workspace = $this->workspaceFor($request);

        DB::transaction(function () use ($meeting, $workspace): void {
            $meeting = $workspace->meetings()
                ->lockForUpdate()
                ->whereKey($meeting->getKey())
                ->firstOrFail();

            $meeting->delete();
        });

        return response()->json(['data' => ['deleted' => true]]);
    }

    /**
     * Schedule two complete speaker rounds followed by an Atlas summary.
     *
     * @param  list<string>  $participants
     */
    private function createDiscussionCycle(
        Meeting $meeting,
        int $firstRound,
        array $participants,
    ): int {
        $firstMessageId = null;

        foreach ([$firstRound, $firstRound + 1] as $round) {
            foreach ($participants as $index => $agentKey) {
                $message = $meeting->messages()->create([
                    'round' => $round,
                    'turn_order' => $index + 1,
                    'speaker_type' => 'agent',
                    'speaker_key' => $agentKey,
                    'kind' => 'response',
                    'status' => 'pending',
                    'content' => '',
                ]);

                $firstMessageId ??= $message->id;
            }
        }

        $meeting->messages()->create([
            'round' => $firstRound + 1,
            'turn_order' => count($participants) + 1,
            'speaker_type' => 'agent',
            'speaker_key' => 'atlas',
            'kind' => 'summary',
            'status' => 'pending',
            'content' => '',
        ]);

        if ($firstMessageId === null) {
            throw new \LogicException('A meeting cycle requires at least one participant.');
        }

        return $firstMessageId;
    }

    private function invalidTransition(): JsonResponse
    {
        return response()->json([
            'message' => 'Status rapat saat ini tidak mengizinkan tindakan tersebut.',
        ], 409);
    }

    private function meetingForUser(Request $request, Meeting $meeting): Meeting
    {
        return $this->workspaceFor($request)->meetings()
            ->whereKey($meeting->getKey())
            ->firstOrFail();
    }
}
