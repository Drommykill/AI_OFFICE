<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Meeting;
use App\Models\MeetingMessage;
use App\Services\Ai\AgentRegistry;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class RunMeetingTurnJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 540;

    public int $tries = 2;

    public int $backoff = 30;

    public function __construct(public readonly int $meetingMessageId) {}

    public function handle(
        AiProviderInterface $aiProvider,
        AgentRegistry $agentRegistry,
    ): void {
        if (! $this->claimForProcessing()) {
            return;
        }

        $message = $this->workspaceMessages()
            ->with('meeting')
            ->whereKey($this->meetingMessageId)
            ->first();

        if ($message === null) {
            return;
        }

        $agentKey = $message->speaker_key;

        if ($agentKey === null) {
            $this->markFailed(
                AiProviderException::INVALID_RESPONSE,
                'Giliran rapat tidak memiliki identitas employee yang valid.',
            );

            Log::warning('AI meeting turn is missing its configured agent.', [
                'provider' => config('ai.default', 'ollama'),
                'error_type' => AiProviderException::INVALID_RESPONSE,
                'meeting_id' => $message->meeting_id,
                'meeting_message_id' => $message->getKey(),
            ]);

            return;
        }

        try {
            $agent = $agentRegistry->get($agentKey);
            $reply = $aiProvider->generate(
                $this->buildPrompt($message, $agentRegistry),
                $agentRegistry->generateOptions(
                    $agentKey,
                    $this->buildSystemPrompt($agent['system_prompt'], $message),
                    overrides: [
                        'options' => ['num_predict' => 384],
                        'timeout' => 60,
                        'retry_times' => 0,
                    ],
                ),
            );

            if (trim($reply['content']) === '') {
                throw new AiProviderException(
                    'The AI provider returned an empty meeting response.',
                    AiProviderException::INVALID_RESPONSE,
                    model: $agent['model'],
                );
            }
        } catch (AiProviderException $exception) {
            $this->markFailed(
                $exception->errorType,
                $exception->publicMessage(),
                $exception->model,
            );

            Log::warning('AI meeting turn failed to generate a response.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $exception->model ?? config("agents.{$agentKey}.model"),
                'error_type' => $exception->errorType,
                'meeting_id' => $message->meeting_id,
                'meeting_message_id' => $message->getKey(),
                'agent' => $agentKey,
            ]);

            return;
        } catch (Throwable $exception) {
            $this->markFailed(
                AiProviderException::PROVIDER_ERROR,
                'Employee AI gagal merespons. Silakan periksa log aplikasi.',
            );

            Log::error('AI meeting turn encountered an unexpected failure.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => config("agents.{$agentKey}.model"),
                'error_type' => AiProviderException::PROVIDER_ERROR,
                'exception_class' => $exception::class,
                'meeting_id' => $message->meeting_id,
                'meeting_message_id' => $message->getKey(),
                'agent' => $agentKey,
            ]);

            return;
        }

        $this->completeTurn($message, $reply);
    }

    public function failed(?Throwable $exception): void
    {
        $this->markFailed(
            AiProviderException::TIMEOUT,
            'Giliran rapat melewati batas waktu atau seluruh percobaan queue telah habis.',
        );

        $message = $this->workspaceMessages()->find($this->meetingMessageId);

        Log::error('AI meeting queue job exhausted its attempts.', [
            'provider' => config('ai.default', 'ollama'),
            'model' => $message?->speaker_key === null
                ? null
                : config("agents.{$message->speaker_key}.model"),
            'error_type' => AiProviderException::TIMEOUT,
            'exception_class' => $exception === null ? null : $exception::class,
            'meeting_id' => $message?->meeting_id,
            'meeting_message_id' => $this->meetingMessageId,
            'agent' => $message?->speaker_key,
        ]);
    }

    private function claimForProcessing(): bool
    {
        $retryAfter = max(
            1,
            (int) config('queue.connections.database.retry_after', 1200),
        );

        return DB::transaction(function () use ($retryAfter): bool {
            $message = $this->workspaceMessages()
                ->lockForUpdate()
                ->whereKey($this->meetingMessageId)
                ->first();

            if ($message === null || in_array($message->status, ['completed', 'failed', 'cancelled'], true)) {
                return false;
            }

            $meeting = Meeting::query()
                ->whereHas('workspace')
                ->lockForUpdate()
                ->whereKey($message->meeting_id)
                ->first();

            if ($meeting === null || $meeting->status !== 'running') {
                return false;
            }

            $processingAt = $message->getRawOriginal('processing_at');

            if (
                $message->status === 'processing'
                && is_string($processingAt)
                && CarbonImmutable::parse($processingAt)->greaterThan(now()->subSeconds($retryAfter))
            ) {
                return false;
            }

            $message->update([
                'status' => 'processing',
                'processing_at' => now(),
                'error_type' => null,
                'error_message' => null,
            ]);

            return true;
        });
    }

    /**
     * @param  array{content: string, model: string, raw: array<string, mixed>}  $reply
     */
    private function completeTurn(
        MeetingMessage $message,
        array $reply,
    ): void {
        DB::transaction(function () use ($message, $reply): void {
            $meeting = Meeting::query()
                ->whereHas('workspace')
                ->lockForUpdate()
                ->whereKey($message->meeting_id)
                ->first();
            $currentMessage = $this->workspaceMessages()
                ->lockForUpdate()
                ->whereKey($message->getKey())
                ->first();

            if (
                $meeting === null
                || $meeting->status !== 'running'
                || $currentMessage === null
                || $currentMessage->status !== 'processing'
            ) {
                return;
            }

            $currentMessage->update([
                'status' => 'completed',
                'content' => trim($reply['content']),
                'model' => $reply['model'],
                'error_type' => null,
                'error_message' => null,
                'processing_at' => null,
                'completed_at' => now(),
            ]);

            $nextMessage = MeetingMessage::query()
                ->where('meeting_id', $meeting->getKey())
                ->where('status', 'pending')
                ->where('id', '>', $currentMessage->getKey())
                ->orderBy('id')
                ->first();

            if ($nextMessage !== null) {
                RunMeetingTurnJob::dispatch($nextMessage->getKey())
                    ->onConnection('database')
                    ->afterCommit();

                return;
            }

            if ($currentMessage->kind !== 'summary') {
                $this->failMeeting(
                    $meeting,
                    $currentMessage,
                    AiProviderException::INVALID_RESPONSE,
                    'Siklus rapat berakhir sebelum Atlas menyusun ringkasan.',
                );

                return;
            }

            $meeting->update([
                'status' => 'awaiting_director',
                'rounds_completed' => $currentMessage->round,
                'processing_at' => null,
                'error_type' => null,
                'error_message' => null,
            ]);
        });
    }

    private function buildPrompt(
        MeetingMessage $message,
        AgentRegistry $agentRegistry,
    ): string {
        $meeting = $message->meeting;
        $previousMessages = MeetingMessage::query()
            ->where('meeting_id', $meeting->getKey())
            ->where('status', 'completed')
            ->where('id', '<', $message->getKey())
            ->orderByDesc('id')
            ->limit(18)
            ->get()
            ->reverse()
            ->values();

        $agents = $agentRegistry->all();
        $transcript = $previousMessages
            ->map(function (MeetingMessage $previousMessage) use ($agents): string {
                $speaker = $previousMessage->speaker_key;
                $name = $speaker === 'director'
                    ? 'Director'
                    : ($agents[$speaker]['name'] ?? $speaker ?? 'Unknown');
                $label = $previousMessage->kind === 'summary'
                    ? 'Ringkasan Atlas'
                    : $name;

                return "{$label}: {$previousMessage->content}";
            })
            ->implode("\n\n");

        $agent = $agents[$message->speaker_key ?? ''];
        $lastSpeaker = $previousMessages->last();
        $lastSpeakerKey = $lastSpeaker?->speaker_key;
        $lastSpeakerName = $lastSpeakerKey === 'director'
            ? 'Director'
            : ($agents[$lastSpeakerKey ?? '']['name'] ?? $lastSpeakerKey ?? 'Director');
        $previousTurnInstruction = $lastSpeaker === null
            ? 'Belum ada tanggapan sebelumnya; berikan pandangan awal.'
            : 'Tanggapi secara langsung kontribusi terakhir dari '.$lastSpeakerName.'; lanjutkan diskusi, bukan mengulang jawabanmu sendiri.';

        return implode("\n\n", [
            'Topik dan arahan Director:',
            $meeting->objective,
            "Kamu berbicara sebagai {$agent['name']} ({$agent['role']}) pada putaran {$message->round}.",
            $previousTurnInstruction,
            'Transkrip percakapan sebelumnya:',
            $transcript === '' ? '(Belum ada.)' : $transcript,
            $message->kind === 'summary'
                ? 'Sebagai Atlas, rangkum keputusan, perbedaan pendapat yang belum selesai, risiko, dan langkah berikutnya. Jangan mengklaim pekerjaan telah dieksekusi.'
                : 'Berikan satu kontribusi singkat yang relevan dengan keahlianmu, tanggapi agen sebelumnya, dan ajukan satu pertanyaan atau saran konkret untuk diteruskan ke agen berikutnya.',
        ]);
    }

    private function buildSystemPrompt(string $agentPrompt, MeetingMessage $message): string
    {
        $meetingInstruction = $message->kind === 'summary'
            ? 'Dalam rapat ini, susun ringkasan akhir dengan bagian Keputusan, Hal yang Belum Terjawab, Risiko, dan Langkah Berikutnya.'
            : 'Dalam rapat ini, gunakan percakapan Bahasa Indonesia yang alami dan ringkas, bukan JSON. Tanggapi isi pembicara sebelumnya secara spesifik.';

        return $agentPrompt."\n\n"
            .'Rapat ini berjalan lokal dengan Ollama. Jangan berasumsi ada layanan cloud, API eksternal, internet, tools, atau izin eksekusi. '
            .'Jangan mengklaim telah mengubah file, menjalankan kode, atau memverifikasi hasil yang tidak tersedia dalam konteks. '
            .$meetingInstruction;
    }

    private function markFailed(
        string $errorType,
        string $errorMessage,
        ?string $model = null,
    ): void {
        DB::transaction(function () use ($errorType, $errorMessage, $model): void {
            $message = $this->workspaceMessages()
                ->lockForUpdate()
                ->whereKey($this->meetingMessageId)
                ->first();

            if ($message === null || in_array($message->status, ['completed', 'cancelled'], true)) {
                return;
            }

            $message->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'model' => $model ?? $message->model,
                'processing_at' => null,
            ]);

            $meeting = Meeting::query()
                ->whereHas('workspace')
                ->lockForUpdate()
                ->whereKey($message->meeting_id)
                ->first();

            if ($meeting === null || $meeting->status !== 'running') {
                return;
            }

            $meeting->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'processing_at' => null,
            ]);

            $meeting->messages()
                ->whereIn('status', ['pending', 'processing'])
                ->update([
                    'status' => 'cancelled',
                    'error_message' => 'Giliran ini dibatalkan karena rapat gagal.',
                    'processing_at' => null,
                ]);
        });
    }

    private function failMeeting(
        Meeting $meeting,
        MeetingMessage $message,
        string $errorType,
        string $errorMessage,
    ): void {
        $message->update([
            'status' => 'failed',
            'error_type' => $errorType,
            'error_message' => $errorMessage,
        ]);

        $meeting->update([
            'status' => 'failed',
            'error_type' => $errorType,
            'error_message' => $errorMessage,
            'processing_at' => null,
        ]);
    }

    /**
     * @return Builder<MeetingMessage>
     */
    private function workspaceMessages(): Builder
    {
        return MeetingMessage::query()->whereHas('meeting.workspace');
    }
}
