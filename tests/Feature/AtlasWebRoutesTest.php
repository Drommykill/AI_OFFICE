<?php

use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;

it('registers Atlas and work-plan endpoints under web middleware instead of api routes', function () {
    $routes = collect(Route::getRoutes()->getRoutes());
    $atlasRoutes = $routes->filter(
        static fn (RoutingRoute $route): bool => str_starts_with($route->uri(), 'atlas/')
            || str_starts_with($route->uri(), 'work-plans/'),
    );

    expect($atlasRoutes)->not->toBeEmpty()
        ->and($routes->contains(
            static fn (RoutingRoute $route): bool => str_starts_with($route->uri(), 'api/atlas'),
        ))->toBeFalse();

    foreach ($atlasRoutes as $route) {
        expect($route->getAction('middleware'))->toContain('web');
    }
});

it('keeps the database queue reservation window above Ollama retry time', function () {
    $timeout = (int) config('ai.ollama.timeout');
    $retryTimes = min(3, max(0, (int) config('ai.ollama.retry_times')));
    $retrySleepMs = min(5000, max(0, (int) config('ai.ollama.retry_sleep_ms')));
    $worstCaseSeconds = ($timeout * ($retryTimes + 1))
        + (($retrySleepMs * $retryTimes) / 1000);

    expect(config('queue.connections.database.retry_after'))
        ->toBeGreaterThan($worstCaseSeconds);
});
