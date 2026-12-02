export const getRemainingMs = (expiresAt, clockOffsetMs = 0, nowMs = Date.now()) => {
    if (!expiresAt) return 0;
    const target = new Date(expiresAt).getTime();
    if (Number.isNaN(target)) return 0;
    return Math.max(0, target - (nowMs + clockOffsetMs));
};

export const formatCountdown = (ms) => {
    if (ms <= 0) return '00h 00m 00s';
    const totalSeconds = Math.floor(ms / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const pad = (n) => String(n).padStart(2, '0');
    if (days > 0) {
        return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
    }
    return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
};

export const formatDurationLabel = (minutes) => {
    const mins = Number(minutes) || 0;
    if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'}`;
    if (mins % 1440 === 0) {
        const days = mins / 1440;
        return `${days} day${days === 1 ? '' : 's'}`;
    }
    if (mins % 60 === 0) {
        const hours = mins / 60;
        return `${hours} hour${hours === 1 ? '' : 's'}`;
    }
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hrs}h ${rem}m`;
};
