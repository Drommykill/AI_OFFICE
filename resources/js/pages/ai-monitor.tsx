import { Head } from '@inertiajs/react';
import { WorkerActivityMenu } from '../components/worker-activity-menu';
import { DirectorLayout } from '../layouts/director-layout';

export default function AiMonitor() {
    return (
        <DirectorLayout
            activeRoute="/ai-monitor"
            title="Pantauan AI"
            subtitle="Lihat status worker, antrean, progres pekerjaan, durasi, dan file hasil."
        >
            <Head title="Pantauan AI" />
            <div className="space-y-5">
                <div className="rounded-2xl border border-[#dfe8df] bg-white px-5 py-4 shadow-[0_12px_35px_-30px_rgba(27,52,54,0.5)]">
                    <p className="text-sm font-semibold text-[#344a43]">
                        Pemantauan langsung
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#78867e]">
                        Data diperbarui otomatis. Status antre berarti job
                        belum tentu sedang dikerjakan; estimasi hanya muncul
                        ketika worker benar-benar aktif.
                    </p>
                </div>
                <WorkerActivityMenu mode="page" />
            </div>
        </DirectorLayout>
    );
}
