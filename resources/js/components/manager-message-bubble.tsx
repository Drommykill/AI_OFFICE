export interface ManagerChatMessage {
    id: number;
    sender: 'director' | 'manager';
    text: string;
    time: string;
}

interface ManagerMessageBubbleProps {
    message: ManagerChatMessage;
}

export function ManagerMessageBubble({ message }: ManagerMessageBubbleProps) {
    const isDirector = message.sender === 'director';

    return (
        <div className={`flex ${isDirector ? 'justify-end' : 'justify-start'}`}>
            <div
                className={`max-w-[82%] sm:max-w-[70%] ${isDirector ? 'items-end' : 'items-start'} flex flex-col`}
            >
                <div
                    className={
                        isDirector
                            ? 'rounded-lg rounded-br-sm border border-cyan-400/30 bg-cyan-500/15 px-4 py-3 text-sm leading-6 text-slate-100'
                            : 'rounded-lg rounded-bl-sm border border-slate-700 bg-slate-800/80 px-4 py-3 text-sm leading-6 text-slate-200'
                    }
                >
                    {message.text}
                </div>
                <span className="mt-1.5 px-1 text-[10px] text-slate-600">
                    {isDirector ? 'Director' : 'Atlas · Manager'} ·{' '}
                    {message.time}
                </span>
            </div>
        </div>
    );
}
