<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('messages', function (Blueprint $table) {
            $table->text('error_message')->nullable()->after('error_type');
        });

        Schema::table('work_plans', function (Blueprint $table) {
            $table->text('error_message')->nullable()->after('error_type');
            $table->longText('report')->nullable()->after('plan');
        });

        Schema::create('work_plan_tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('work_plan_id')->constrained()->cascadeOnDelete();
            $table->string('task_key');
            $table->string('title');
            $table->string('assigned_agent');
            $table->json('depends_on');
            $table->string('status')->default('pending');
            $table->text('output_summary')->nullable();
            $table->json('result_payload')->nullable();
            $table->json('artifact_payload')->nullable();
            $table->string('error_type')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('processing_at')->nullable();
            $table->timestamps();

            $table->unique(['work_plan_id', 'task_key']);
            $table->index(['work_plan_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('work_plan_tasks');

        Schema::table('messages', function (Blueprint $table) {
            $table->dropColumn('error_message');
        });

        Schema::table('work_plans', function (Blueprint $table) {
            $table->dropColumn(['error_message', 'report']);
        });
    }
};
