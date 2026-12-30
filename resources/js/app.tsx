import { createInertiaApp } from '@inertiajs/react';
import { MusicPlayer } from './components/music-player';
import { WorkspaceTransitionProvider } from './components/workspace-transition';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    withApp: (app) => (
        <WorkspaceTransitionProvider>
            {app}
            <MusicPlayer />
        </WorkspaceTransitionProvider>
    ),
    progress: {
        color: '#4B5563',
    },
});
