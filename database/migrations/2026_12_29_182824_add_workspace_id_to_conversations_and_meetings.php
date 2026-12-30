<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('conversations', function (Blueprint $table) {
            $table->foreignId('workspace_id')
                ->nullable()
                ->constrained('workspaces')
                ->nullOnDelete();
        });

        Schema::table('meetings', function (Blueprint $table) {
            $table->foreignId('workspace_id')
                ->nullable()
                ->constrained('workspaces')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('meetings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('workspace_id');
        });

        Schema::table('conversations', function (Blueprint $table) {
            $table->dropConstrainedForeignId('workspace_id');
        });
    }
};
