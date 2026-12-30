<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('messages', function (Blueprint $table) {
            $table->string('status')->default('completed')->after('content');
            $table->string('error_type')->nullable()->after('status');
            $table->timestamp('processing_at')->nullable()->after('error_type');
            $table->foreignId('in_reply_to_message_id')
                ->nullable()
                ->after('processing_at')
                ->constrained('messages')
                ->nullOnDelete();
        });

        Schema::table('work_plans', function (Blueprint $table) {
            $table->json('plan')->nullable()->change();
            $table->string('error_type')->nullable()->after('status');
            $table->timestamp('processing_at')->nullable()->after('error_type');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('work_plans')
            ->whereNull('plan')
            ->update(['plan' => json_encode(new stdClass, JSON_THROW_ON_ERROR)]);

        Schema::table('messages', function (Blueprint $table) {
            $table->dropForeign(['in_reply_to_message_id']);
            $table->dropColumn([
                'status',
                'error_type',
                'processing_at',
                'in_reply_to_message_id',
            ]);
        });

        Schema::table('work_plans', function (Blueprint $table) {
            $table->dropColumn(['error_type', 'processing_at']);
            $table->json('plan')->nullable(false)->change();
        });
    }
};
