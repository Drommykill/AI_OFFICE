<?php

namespace App\Providers;

use App\Contracts\AiProviderInterface;
use App\Services\Ai\FakeAiProvider;
use App\Services\Ai\OllamaProvider;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use InvalidArgumentException;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(AiProviderInterface::class, function ($app): AiProviderInterface {
            return match (config('ai.default')) {
                'ollama' => $app->make(OllamaProvider::class),
                'fake' => $app->make(FakeAiProvider::class),
                default => throw new InvalidArgumentException(
                    'Unsupported AI provider configured: '.(string) config('ai.default'),
                ),
            };
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
