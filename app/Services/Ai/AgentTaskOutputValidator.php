<?php

namespace App\Services\Ai;

use App\Models\WorkPlanTask;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use JsonException;

class AgentTaskOutputValidator
{
    /**
     * @param  array{name: string, media_type: string, required_terms?: list<string>}|null  $expectedArtifact
     * @return array{
     *     summary: string,
     *     evidence: list<string>,
     *     assumptions: list<string>,
     *     artifact: array{name: string, media_type: string, content: string}|null,
     *     files: list<array{path: string, media_type: string, content: string}>
     * }
     *
     * @throws ValidationException
     */
    public function validate(mixed $output, ?array $expectedArtifact = null): array
    {
        if (! is_array($output) || array_is_list($output)) {
            throw ValidationException::withMessages([
                'output' => ['Hasil task harus berupa objek JSON.'],
            ]);
        }

        $artifactMediaType = is_array($output['artifact'] ?? null)
            && is_string($output['artifact']['media_type'] ?? null)
            ? $output['artifact']['media_type']
            : null;
        $artifactContentLimit = str_starts_with($artifactMediaType ?? '', 'video/')
            ? 14_000_000
            : 100_000;

        /** @var array{
         *     summary: string,
         *     evidence: list<string>,
         *     assumptions: list<string>,
         *     artifact: array{name: string, media_type: string, content: string}|null,
         *     files?: list<array{path: string, media_type: string, content: string}>
         * } $validated
         */
        $validated = Validator::make($output, [
            'summary' => ['required', 'string', 'min:1', 'max:4000'],
            'evidence' => ['present', 'array', 'list'],
            'evidence.*' => ['required', 'string', 'min:1', 'max:4000'],
            'assumptions' => ['present', 'array', 'list'],
            'assumptions.*' => ['required', 'string', 'min:1', 'max:4000'],
            'artifact' => $expectedArtifact === null
                ? ['present', 'nullable', 'array:name,media_type,content']
                : ['required', 'array:name,media_type,content'],
            'artifact.name' => ['required_with:artifact', 'string', 'min:1', 'max:255'],
            'artifact.media_type' => ['required_with:artifact', 'string', 'min:1', 'max:100'],
            'artifact.content' => ['required_with:artifact', 'string', 'min:1', "max:{$artifactContentLimit}"],
            'files' => ['sometimes', 'array', 'list', 'max:20'],
            'files.*' => ['required', 'array:path,media_type,content'],
            'files.*.path' => ['required', 'string', 'max:255', 'regex:/\\A[a-zA-Z0-9._-]+(?:\\/[a-zA-Z0-9._-]+)*\\z/'],
            'files.*.media_type' => ['required', 'string', 'max:100', 'regex:/\\A[a-z0-9][a-z0-9!#$&^_.+-]*\\/[a-z0-9][a-z0-9!#$&^_.+-]*\\z/i'],
            'files.*.content' => ['required', 'string', 'min:80', 'max:100000'],
        ])->validate();

        $validated['files'] ??= [];
        $filePaths = [];

        foreach ($validated['files'] as $file) {
            if (
                ! $this->isSafeRelativePath($file['path'])
                || $file['path'] === ($validated['artifact']['name'] ?? null)
                || in_array($file['path'], $filePaths, true)
                || $this->mediaTypeForPath($file['path']) !== $file['media_type']
            ) {
                throw ValidationException::withMessages([
                    'files' => ['File tambahan harus memakai path unik dan media type yang sesuai dengan ekstensi.'],
                ]);
            }

            $filePaths[] = $file['path'];
            $this->assertArtifactFileQuality(
                $file['content'],
                $file['media_type'],
                $file['path'],
            );
        }

        if ($validated['artifact'] === null && $validated['files'] !== []) {
            throw ValidationException::withMessages([
                'files' => ['File tambahan memerlukan satu artifact utama.'],
            ]);
        }

        if (
            $expectedArtifact !== null
            && (
                $validated['artifact'] === null
                || $validated['artifact']['name'] !== $expectedArtifact['name']
                || $validated['artifact']['media_type'] !== $expectedArtifact['media_type']
            )
        ) {
            throw ValidationException::withMessages([
                'artifact' => [
                    "Artifact wajib menggunakan nama {$expectedArtifact['name']} dan media type {$expectedArtifact['media_type']}.",
                ],
            ]);
        }

        if ($expectedArtifact !== null) {
            $artifactContent = trim($validated['artifact']['content']);

            $isServerGeneratedZip = $expectedArtifact['media_type'] === 'application/zip'
                && $artifactContent === '__SERVER_GENERATE_ZIP__';

            if ($isServerGeneratedZip && $validated['files'] === []) {
                throw ValidationException::withMessages([
                    'files' => [
                        'ZIP harus memiliki minimal satu file sumber untuk dikemas oleh server.',
                    ],
                ]);
            }

            $minimumLength = $expectedArtifact['media_type'] === 'text/html' ? 1800 : 80;

            if (! $isServerGeneratedZip && mb_strlen($artifactContent) < $minimumLength) {
                throw ValidationException::withMessages([
                    'artifact.content' => [
                        "Artifact {$expectedArtifact['name']} harus berisi deliverable lengkap, bukan teks singkat atau placeholder.",
                    ],
                ]);
            }

            if (! $isServerGeneratedZip) {
                $this->assertArtifactFileQuality(
                    $artifactContent,
                    $expectedArtifact['media_type'],
                    $expectedArtifact['name'],
                );
            }

            $relatedContent = implode("\n", array_column($validated['files'], 'content'));
            $completeContent = $artifactContent."\n".$relatedContent;

            $placeholderContent = $isServerGeneratedZip
                ? ''
                : ($this->isTextualMediaType($expectedArtifact['media_type'])
                    ? $artifactContent
                    : '');

            foreach ($validated['files'] as $file) {
                if ($this->isTextualMediaType($file['media_type'])) {
                    $placeholderContent .= "\n".$file['content'];
                }
            }

            if (
                preg_match(
                    '/lorem ipsum|todo\s*:|tbd\b|coming soon|akan disisipkan|insert\s+(?:code|content|text)\s+here|work\s*plan(?:\s+\d+\s+tasks?|\s+untuk\b)/i',
                    $placeholderContent,
                ) === 1
            ) {
                throw ValidationException::withMessages([
                    'artifact.content' => ['Artifact masih berisi placeholder dan belum menjadi hasil kerja.'],
                ]);
            }

            if (in_array($expectedArtifact['media_type'], ['text/plain', 'application/json'], true)) {
                $lines = array_filter(
                    array_map(
                        static fn (string $line): string => trim($line),
                        preg_split('/\R/u', $artifactContent) ?: [],
                    ),
                    static fn (string $line): bool => mb_strlen($line) > 24,
                );

                $repeatedLineCounts = array_count_values($lines);

                if ($repeatedLineCounts !== [] && max($repeatedLineCounts) >= 4) {
                    throw ValidationException::withMessages([
                        'artifact.content' => ['Artifact berisi baris berulang dan belum menjadi deliverable yang substantif.'],
                    ]);
                }
            }

            if ($expectedArtifact['media_type'] === 'text/html') {
                if (
                    preg_match('/<html\b/i', $artifactContent) !== 1
                    || preg_match('/<body\b/i', $artifactContent) !== 1
                ) {
                    throw ValidationException::withMessages([
                        'artifact.content' => ['Artifact HTML harus berupa dokumen lengkap dengan elemen html dan body.'],
                    ]);
                }

                foreach ($expectedArtifact['required_terms'] ?? [] as $term) {
                    if (! str_contains(mb_strtolower($completeContent), mb_strtolower($term))) {
                        throw ValidationException::withMessages([
                            'artifact.content' => ["Artifact HTML belum mencakup kebutuhan: {$term}."],
                        ]);
                    }
                }

                if (
                    ($expectedArtifact['required_terms'] ?? []) !== []
                    && preg_match('/<script\b/i', $artifactContent) !== 1
                    && ! collect($validated['files'])->contains(
                        static fn (array $file): bool => preg_match('/\.(?:[cm]?js|tsx?)\z/i', $file['path']) === 1,
                    )
                ) {
                    throw ValidationException::withMessages([
                        'artifact.content' => ['Website interaktif harus menyertakan JavaScript inline atau file pendukung.'],
                    ]);
                }
            }
        }

        if ($expectedArtifact === null && $validated['artifact'] !== null) {
            $this->validateArtifactContent(
                $validated['artifact']['content'],
                $validated['artifact']['media_type'],
                $validated['artifact']['name'],
            );
        }

        return $validated;
    }

    public function validateArtifactContent(string $content, string $mediaType, string $path): void
    {
        $this->assertArtifactFileQuality($content, $mediaType, $path);
    }

    /**
     * @return array{name: string, media_type: string, required_terms?: list<string>}|null
     */
    public function expectedArtifactForTask(WorkPlanTask $task): ?array
    {
        $plan = $task->workPlan->plan;

        if (! is_array($plan)) {
            return null;
        }

        $taskDefinitions = $plan['tasks'];
        $expectedOutputs = $plan['expected_outputs'];

        if (count($taskDefinitions) !== count($expectedOutputs)) {
            return null;
        }

        $taskIndex = array_search(
            $task->task_key,
            array_column($taskDefinitions, 'id'),
            true,
        );

        if (! is_int($taskIndex)) {
            return null;
        }

        $name = $expectedOutputs[$taskIndex] ?? null;

        if (
            ! is_string($name)
            || ! $this->isSafeRelativeArtifactPath($name)
        ) {
            return null;
        }

        $mediaType = $this->mediaTypeForPath($name);

        $artifact = [
            'name' => $name,
            'media_type' => $mediaType,
        ];

        if ($mediaType === 'text/html') {
            $artifact['required_terms'] = $this->requiredHtmlTerms($plan);
        }

        return $artifact;
    }

    public function isSafeRelativeArtifactPath(string $path): bool
    {
        return $this->isSafeRelativePath($path)
            && preg_match('/\A[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*\z/', $path) === 1;
    }

    private function mediaTypeForPath(string $path): string
    {
        $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        $fileName = strtolower(basename($path));

        if (in_array($fileName, ['artisan', 'dockerfile', 'makefile', '.gitignore', '.env.example', '.editorconfig', '.htaccess'], true)) {
            return $fileName === 'artisan' ? 'text/x-php' : 'text/plain';
        }

        return match ($extension) {
            'html', 'htm' => 'text/html',
            'txt', 'md', 'csv' => 'text/plain',
            'json' => 'application/json',
            'css' => 'text/css',
            'js', 'mjs', 'cjs' => 'text/javascript',
            'ts', 'tsx', 'jsx', 'vue', 'xml', 'sql', 'yaml', 'yml' => 'text/plain',
            'php' => 'text/x-php',
            'svg' => 'image/svg+xml',
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            'mp3' => 'audio/mpeg',
            'mp4' => 'video/mp4',
            'zip' => 'application/zip',
            'wav' => 'audio/wav',
            'ogg' => 'audio/ogg',
            'webm' => 'video/webm',
            default => 'text/plain',
        };
    }

    private function isTextualMediaType(string $mediaType): bool
    {
        return str_starts_with($mediaType, 'text/')
            || in_array($mediaType, [
                'application/json',
                'application/javascript',
                'application/xml',
            ], true);
    }

    private function isSafeRelativePath(string $path): bool
    {
        foreach (explode('/', $path) as $segment) {
            if (in_array($segment, ['', '.', '..'], true)) {
                return false;
            }
        }

        return true;
    }

    private function assertArtifactFileQuality(
        string $content,
        string $mediaType,
        string $path,
    ): void {
        $content = trim($content);

        if (in_array($mediaType, [
            'image/png',
            'image/jpeg',
            'image/webp',
            'image/gif',
            'audio/mpeg',
            'audio/wav',
            'audio/ogg',
            'video/mp4',
            'video/webm',
            'application/zip',
        ], true)) {
            if (preg_match('/\Adata:'.preg_quote($mediaType, '/').';base64,([\s\S]+)\z/i', $content, $matches) === 1) {
                $content = $matches[1];
            }

            $binaryContent = base64_decode(preg_replace('/\s/', '', $content), true);

            if ($binaryContent === false) {
                throw ValidationException::withMessages([
                    'artifact.content' => ["File media {$path} harus berisi data base64 yang valid."],
                ]);
            }

            $hasValidContainer = match ($mediaType) {
                'video/mp4' => strlen($binaryContent) >= 16
                    && substr($binaryContent, 4, 4) === 'ftyp'
                    && str_contains($binaryContent, 'moov')
                    && str_contains($binaryContent, 'mdat'),
                'video/webm' => str_starts_with($binaryContent, "\x1A\x45\xDF\xA3")
                    && str_contains($binaryContent, 'webm'),
                'application/zip' => str_starts_with($binaryContent, "PK\x03\x04")
                    || str_starts_with($binaryContent, "PK\x05\x06")
                    || str_starts_with($binaryContent, "PK\x07\x08"),
                default => true,
            };

            if (! $hasValidContainer) {
                throw ValidationException::withMessages([
                    'artifact.content' => ["File {$path} tidak memiliki struktur {$mediaType} yang valid."],
                ]);
            }

            return;
        }

        if (
            preg_match(
                '/lorem ipsum|todo\s*:|tbd\b|coming soon|akan disisipkan|insert\s+(?:code|content|text)\s+here|work\s*plan(?:\s+\d+\s+tasks?|\s+untuk\b)/i',
                $content,
            ) === 1
        ) {
            throw ValidationException::withMessages([
                'artifact.content' => ["File {$path} masih berisi placeholder."],
            ]);
        }

        if ($mediaType === 'application/json') {
            try {
                json_decode($content, true, 512, JSON_THROW_ON_ERROR);
            } catch (JsonException) {
                throw ValidationException::withMessages([
                    'artifact.content' => ["File JSON {$path} tidak valid."],
                ]);
            }
        }

        if (in_array($mediaType, ['text/css', 'text/javascript', 'text/x-php'], true)) {
            $source = preg_replace(
                [
                    '/\/\*[\s\S]*?\*\//',
                    '/<!--[\s\S]*?-->/',
                    '/^\s*\/\/.*$/m',
                    '/^\s*#.*$/m',
                ],
                '',
                $content,
            );
            $source = trim(str_replace(['<?php', '?>'], '', $source ?? ''));

            if ($source === '') {
                throw ValidationException::withMessages([
                    'artifact.content' => ["File kode {$path} hanya berisi komentar atau placeholder."],
                ]);
            }
        }
    }

    /**
     * @param  array<string, mixed>  $plan
     * @return list<string>
     */
    private function requiredHtmlTerms(array $plan): array
    {
        $criteria = array_merge(
            is_array($plan['requirements'] ?? null) ? $plan['requirements'] : [],
            is_array($plan['acceptance_criteria'] ?? null) ? $plan['acceptance_criteria'] : [],
        );
        $termCandidates = ['check-in', 'check-out', 'riwayat', 'filter', 'localstorage', 'demo lokal'];
        $requiredTerms = [];

        foreach ($termCandidates as $term) {
            foreach ($criteria as $criterion) {
                if (is_string($criterion) && str_contains(mb_strtolower($criterion), $term)) {
                    $requiredTerms[] = $term;

                    break;
                }
            }
        }

        return $requiredTerms;
    }
}
