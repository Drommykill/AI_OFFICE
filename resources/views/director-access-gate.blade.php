<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AI Virtual Office — Verifikasi Director</title>
    <!-- Google Fonts: Inter & JetBrains Mono -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
    <style>
        /* Design Tokens — Swiss-Editorial Daylight */
        :root {
            --bg-stone: #F4F3EF;
            --surface-paper: #FBFAF8;
            --surface-subtle: #EEEDE8;
            --ink-obsidian: #141413;
            --ink-muted: #6E6D68;
            --border-hairline: #D9D6CE;
            --accent-terracotta: #D95D39;
            --accent-terracotta-soft: rgba(217, 93, 57, 0.08);
            --accent-emerald: #1F5E43;
            --accent-emerald-soft: rgba(31, 94, 67, 0.08);

            --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;

            /* Editorial Motion Curves */
            --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
            --ease-exit: cubic-bezier(0.4, 0, 0.2, 1);
        }

        /* Reset & Base */
        *, *::before, *::after {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
        }

        html, body {
            width: 100%;
            min-height: 100vh;
            background-color: var(--bg-stone);
            color: var(--ink-obsidian);
            font-family: var(--font-sans);
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            overflow-x: hidden;
        }

        /* Subtle Architectural Grid Background */
        .page-bg {
            position: fixed;
            inset: 0;
            background-image:
                linear-gradient(to right, rgba(20, 20, 19, 0.024) 1px, transparent 1px),
                linear-gradient(to bottom, rgba(20, 20, 19, 0.024) 1px, transparent 1px);
            background-size: 64px 64px;
            pointer-events: none;
            z-index: 0;
        }

        /* Minimal Editorial Header */
        .site-header {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            height: 64px;
            padding: 0 clamp(20px, 4vw, 48px);
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1px solid var(--border-hairline);
            background-color: rgba(244, 243, 239, 0.86);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            z-index: 20;
        }

        .brand {
            display: inline-flex;
            align-items: center;
            gap: 10px;
            font-size: 14px;
            font-weight: 600;
            letter-spacing: -0.02em;
            color: var(--ink-obsidian);
        }

        .brand-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background-color: var(--accent-terracotta);
            flex-shrink: 0;
        }

        .clock-pill {
            font-family: var(--font-mono);
            font-size: 12px;
            color: var(--ink-muted);
            letter-spacing: 0.02em;
        }

        /* Main Stage */
        .stage {
            position: relative;
            z-index: 10;
            min-height: 100vh;
            padding: 96px 20px 64px;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        /* ----------------------------------------
         * VIEW 1: Post-Login Confirmation Card
         * ---------------------------------------- */
        .post-login-card {
            width: 100%;
            max-width: 440px;
            background-color: var(--surface-paper);
            border: 1px solid var(--border-hairline);
            border-radius: 14px;
            padding: 34px 32px;
            box-shadow: 0 2px 14px rgba(20, 20, 19, 0.03);
            transition:
                opacity 0.45s var(--ease-spring),
                transform 0.58s var(--ease-spring);
        }

        .post-login-card.is-hidden {
            opacity: 0;
            transform: translateY(-14px) scale(0.985);
            pointer-events: none;
            position: absolute;
        }

        .status-pill {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            padding: 5px 10px;
            border: 1px solid rgba(31, 94, 67, 0.22);
            background-color: var(--accent-emerald-soft);
            border-radius: 999px;
            font-family: var(--font-mono);
            font-size: 11px;
            font-weight: 500;
            color: var(--accent-emerald);
            letter-spacing: 0.04em;
            text-transform: uppercase;
            margin-bottom: 20px;
        }

        .dot-emerald {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background-color: var(--accent-emerald);
            flex-shrink: 0;
        }

        .card-title {
            font-size: 22px;
            font-weight: 600;
            letter-spacing: -0.025em;
            line-height: 1.25;
            margin-bottom: 8px;
        }

        .card-desc {
            font-size: 14px;
            line-height: 1.6;
            color: var(--ink-muted);
            margin-bottom: 26px;
        }

        .meta-hairline {
            border-top: 1px solid var(--border-hairline);
            padding-top: 16px;
            margin-bottom: 24px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 12px;
            color: var(--ink-muted);
        }

        .meta-hairline strong {
            color: var(--ink-obsidian);
            font-weight: 500;
            font-family: var(--font-mono);
        }

        /* Editorial Buttons */
        .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            font-family: var(--font-sans);
            font-size: 14px;
            font-weight: 500;
            letter-spacing: -0.01em;
            border-radius: 8px;
            padding: 12px 18px;
            cursor: pointer;
            border: 1px solid transparent;
            transition:
                background-color 0.24s var(--ease-spring),
                border-color 0.24s var(--ease-spring),
                color 0.24s var(--ease-spring),
                transform 0.18s var(--ease-spring),
                opacity 0.22s ease;
        }

        .btn:active:not(:disabled) {
            transform: scale(0.985);
        }

        .btn:focus-visible {
            outline: 2px solid var(--ink-obsidian);
            outline-offset: 2px;
        }

        .btn-primary {
            width: 100%;
            background-color: var(--ink-obsidian);
            color: var(--surface-paper);
        }

        .btn-primary:hover:not(:disabled) {
            background-color: #262624;
        }

        .btn-primary:disabled {
            opacity: 0.42;
            cursor: not-allowed;
        }

        .btn-secondary {
            background-color: transparent;
            color: var(--ink-muted);
            border-color: var(--border-hairline);
        }

        .btn-secondary:hover:not(:disabled) {
            color: var(--ink-obsidian);
            border-color: var(--ink-obsidian);
        }

        .btn-ghost {
            padding: 5px 9px;
            font-size: 11px;
            font-family: var(--font-mono);
            font-weight: 500;
            letter-spacing: 0.02em;
            color: var(--ink-muted);
            background-color: transparent;
            border: 1px solid transparent;
            border-radius: 6px;
            cursor: pointer;
            transition: color 0.2s ease, background-color 0.2s ease, border-color 0.2s ease;
        }

        .btn-ghost:hover:not(:disabled) {
            color: var(--ink-obsidian);
            background-color: var(--surface-subtle);
        }

        .btn-ghost:disabled {
            opacity: 0.4;
            cursor: not-allowed;
        }

        /* ----------------------------------------
         * VIEW 2: Secret Code Modal & Backdrop
         * ---------------------------------------- */
        .modal-scrim {
            position: fixed;
            inset: 0;
            z-index: 40;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 14px;
            padding: 20px;
            background-color: rgba(244, 243, 239, 0.56);
            backdrop-filter: blur(0px);
            -webkit-backdrop-filter: blur(0px);
            opacity: 0;
            pointer-events: none;
            transition:
                opacity 0.46s var(--ease-spring),
                backdrop-filter 0.52s var(--ease-spring),
                -webkit-backdrop-filter 0.52s var(--ease-spring);
        }

        .modal-scrim.is-open {
            opacity: 1;
            backdrop-filter: blur(9px);
            -webkit-backdrop-filter: blur(9px);
            pointer-events: auto;
        }

        .modal-scrim.is-exiting {
            opacity: 0;
            backdrop-filter: blur(0px);
            -webkit-backdrop-filter: blur(0px);
            pointer-events: none;
            transition:
                opacity 0.4s var(--ease-exit) 0.1s,
                backdrop-filter 0.4s var(--ease-exit) 0.1s,
                -webkit-backdrop-filter 0.4s var(--ease-exit) 0.1s;
        }

        /* Elevated Secret Code Modal */
        .secret-modal {
            position: relative;
            width: 100%;
            max-width: 460px;
            background-color: var(--surface-paper);
            border: 1px solid var(--border-hairline);
            border-radius: 14px;
            padding: 36px 32px 30px;
            box-shadow:
                0 28px 64px rgba(20, 20, 19, 0.08),
                0 2px 8px rgba(20, 20, 19, 0.04);
            overflow: hidden;

            opacity: 0;
            transform: translateY(22px) scale(0.96);
            clip-path: inset(10% 0% 0% 0% round 14px);
            transition:
                opacity 0.48s var(--ease-spring),
                transform 0.62s var(--ease-spring),
                clip-path 0.62s var(--ease-spring);
        }

        .modal-scrim.is-open .secret-modal {
            opacity: 1;
            transform: translateY(0) scale(1);
            clip-path: inset(0% 0% 0% 0% round 14px);
        }

        .modal-scrim.is-exiting .secret-modal {
            opacity: 0;
            transform: translateY(-16px) scale(0.965);
            clip-path: inset(0% 0% 100% 0% round 14px);
            transition:
                opacity 0.34s var(--ease-exit),
                transform 0.46s var(--ease-exit),
                clip-path 0.48s var(--ease-spring);
        }

        /* Subtle 1-Minute Hairline Progress Bar Along Top Edge of Modal */
        .modal-progress-track {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 2px;
            background-color: rgba(20, 20, 19, 0.06);
            overflow: hidden;
            z-index: 6;
        }

        .modal-progress-fill {
            height: 100%;
            width: 100%;
            background-color: rgba(20, 20, 19, 0.52);
            transform-origin: left center;
            transform: scaleX(1);
            transition:
                transform 0.25s linear,
                background-color 0.45s ease;
        }

        .secret-modal.is-warning .modal-progress-fill {
            background-color: var(--accent-terracotta);
        }

        .secret-modal.is-expired .modal-progress-fill {
            transform: scaleX(0);
            background-color: var(--accent-terracotta);
        }

        .secret-modal.is-verified .modal-progress-fill {
            transform: scaleX(1) !important;
            background-color: var(--accent-emerald);
            transition: transform 0.55s var(--ease-spring), background-color 0.35s ease;
        }

        /* Modal Header */
        .modal-header {
            position: relative;
            margin-bottom: 26px;
        }

        .modal-top-meta {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 10px;
        }

        .modal-eyebrow {
            font-family: var(--font-mono);
            font-size: 11px;
            font-weight: 500;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--ink-muted);
            display: inline-flex;
            align-items: center;
            gap: 8px;
        }

        .timer-label {
            font-family: var(--font-mono);
            font-size: 11px;
            font-weight: 500;
            letter-spacing: 0.04em;
            color: var(--ink-muted);
            transition: color 0.35s ease;
        }

        .secret-modal.is-warning .timer-label,
        .secret-modal.is-expired .timer-label {
            color: var(--accent-terracotta);
        }

        .secret-modal.is-verified .timer-label {
            color: var(--accent-emerald);
        }

        .modal-title {
            font-size: 24px;
            font-weight: 600;
            letter-spacing: -0.025em;
            line-height: 1.2;
            color: var(--ink-obsidian);
            margin-bottom: 7px;
        }

        .modal-subtitle {
            font-size: 14px;
            line-height: 1.5;
            color: var(--ink-muted);
        }

        /* Tactile "TERVERIFIKASI" Stamp */
        .stamp-verified {
            position: absolute;
            top: 22px;
            right: 26px;
            padding: 6px 11px;
            border: 1.5px solid var(--accent-emerald);
            border-radius: 4px;
            font-family: var(--font-mono);
            font-size: 10px;
            font-weight: 500;
            letter-spacing: 0.14em;
            color: var(--accent-emerald);
            background-color: rgba(251, 250, 248, 0.94);
            text-transform: uppercase;
            pointer-events: none;
            opacity: 0;
            transform: rotate(-10deg) scale(1.65);
            transition:
                opacity 0.22s ease,
                transform 0.44s var(--ease-spring);
            z-index: 8;
        }

        .secret-modal.is-verified .stamp-verified {
            opacity: 1;
            transform: rotate(-5deg) scale(1);
        }

        /* Six Single-Character Input Slots */
        .code-grid {
            display: grid;
            grid-template-columns: repeat(6, 1fr);
            gap: clamp(6px, 2vw, 10px);
            margin-bottom: 14px;
            transition: opacity 0.3s ease;
        }

        .secret-modal.is-expired .code-grid {
            opacity: 0.45;
        }

        .code-grid.is-shaking {
            animation: shakeHorizontal 0.42s var(--ease-spring);
        }

        @keyframes shakeHorizontal {
            0%, 100% { transform: translateX(0); }
            18% { transform: translateX(-7px); }
            36% { transform: translateX(6px); }
            54% { transform: translateX(-4px); }
            72% { transform: translateX(3px); }
            88% { transform: translateX(-1px); }
        }

        .code-slot-wrap {
            position: relative;
        }

        .code-slot {
            width: 100%;
            aspect-ratio: 1 / 1.18;
            max-height: 62px;
            text-align: center;
            font-family: var(--font-mono);
            font-size: clamp(18px, 4.5vw, 22px);
            font-weight: 500;
            text-transform: uppercase;
            color: var(--ink-obsidian);
            background-color: var(--bg-stone);
            border: 1px solid var(--border-hairline);
            border-radius: 8px;
            outline: none;
            caret-color: var(--accent-terracotta);
            transition:
                background-color 0.22s var(--ease-spring),
                border-color 0.22s var(--ease-spring),
                color 0.22s var(--ease-spring),
                transform 0.2s var(--ease-spring);
        }

        .code-slot:hover:not(:disabled) {
            border-color: #B9B5AC;
        }

        .code-slot:focus {
            background-color: var(--surface-paper);
            border-color: var(--ink-obsidian);
        }

        .code-slot:disabled {
            cursor: not-allowed;
        }

        /* Micro-scale pop on character entry */
        .code-slot.is-popping {
            animation: charPop 0.24s var(--ease-spring);
        }

        @keyframes charPop {
            0% { transform: scale(1); }
            45% { transform: scale(1.06); }
            100% { transform: scale(1); }
        }

        /* Ink-pulse focus underline */
        .slot-ink {
            position: absolute;
            left: 8px;
            right: 8px;
            bottom: 5px;
            height: 2px;
            border-radius: 2px;
            background-color: var(--ink-obsidian);
            transform: scaleX(0);
            transform-origin: center;
            transition:
                transform 0.3s var(--ease-spring),
                background-color 0.24s ease;
            pointer-events: none;
        }

        .code-slot:focus + .slot-ink,
        .code-slot.has-value + .slot-ink {
            transform: scaleX(1);
        }

        /* Invalid Error State — Muted Terracotta */
        .code-grid.is-error .code-slot {
            border-color: var(--accent-terracotta);
            background-color: var(--accent-terracotta-soft);
            color: var(--accent-terracotta);
        }

        .code-grid.is-error .slot-ink {
            background-color: var(--accent-terracotta);
            transform: scaleX(1);
        }

        /* Verified Emerald Sweep */
        .code-grid.is-verified .code-slot {
            border-color: var(--accent-emerald);
            background-color: var(--accent-emerald-soft);
            color: var(--accent-emerald);
            transition-delay: calc(var(--i, 0) * 45ms);
        }

        .code-grid.is-verified .slot-ink {
            background-color: var(--accent-emerald);
            transform: scaleX(1);
            transition-delay: calc(var(--i, 0) * 45ms);
        }

        /* Feedback row */
        .modal-feedback-row {
            min-height: 20px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 24px;
            font-size: 12px;
        }

        .feedback-msg {
            color: var(--ink-muted);
            transition: color 0.25s ease;
        }

        .feedback-msg.is-error {
            color: var(--accent-terracotta);
            font-weight: 500;
        }

        .feedback-msg.is-success {
            color: var(--accent-emerald);
            font-weight: 500;
        }

        .modal-actions {
            display: flex;
            align-items: center;
            gap: 10px;
        }

        .modal-actions .btn-primary {
            flex: 1;
        }

        /* ----------------------------------------
         * Unobtrusive Floating Session Pass Slip
         * ---------------------------------------- */
        .session-pass-slip {
            width: 100%;
            max-width: 460px;
            background-color: rgba(251, 250, 248, 0.92);
            border: 1px dashed var(--border-hairline);
            border-radius: 12px;
            padding: 14px 16px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
            opacity: 0;
            transform: translateY(14px);
            transition:
                opacity 0.5s var(--ease-spring) 0.1s,
                transform 0.58s var(--ease-spring) 0.1s,
                border-color 0.25s ease;
        }

        .modal-scrim.is-open .session-pass-slip {
            opacity: 1;
            transform: translateY(0);
        }

        .modal-scrim.is-exiting .session-pass-slip {
            opacity: 0;
            transform: translateY(8px);
            transition: opacity 0.28s ease, transform 0.34s var(--ease-exit);
        }

        .slip-left {
            display: flex;
            flex-direction: column;
            gap: 2px;
            min-width: 120px;
        }

        .slip-label {
            font-family: var(--font-mono);
            font-size: 10px;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--ink-muted);
        }

        .slip-code {
            font-family: var(--font-mono);
            font-size: 16px;
            font-weight: 500;
            letter-spacing: 0.16em;
            color: var(--ink-obsidian);
            user-select: all;
        }

        .slip-code.is-masked {
            letter-spacing: 0.24em;
            color: var(--ink-muted);
        }

        .slip-actions {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            flex-wrap: wrap;
        }

        .slip-toast {
            font-family: var(--font-mono);
            font-size: 10px;
            color: var(--accent-emerald);
            opacity: 0;
            transition: opacity 0.2s ease;
            margin-left: 4px;
        }

        .slip-toast.is-visible {
            opacity: 1;
        }

        /* ----------------------------------------
         * Multi-Layer Editorial Curtain Wipe
         * ---------------------------------------- */
        .curtain-layer {
            position: fixed;
            inset: 0;
            pointer-events: none;
            transform: translateY(100%);
        }

        .curtain-layer-accent {
            z-index: 59;
            background-color: var(--accent-terracotta);
            transition: transform 0.58s var(--ease-spring);
        }

        .curtain-layer-ink {
            z-index: 60;
            background-color: var(--ink-obsidian);
            display: flex;
            align-items: center;
            justify-content: center;
            transition: transform 0.66s var(--ease-spring) 0.06s;
        }

        .curtain-layer.is-covering {
            transform: translateY(0%);
            pointer-events: auto;
        }

        .curtain-layer-accent.is-revealing {
            transform: translateY(-100%);
            transition: transform 0.68s var(--ease-spring) 0.08s;
        }

        .curtain-layer-ink.is-revealing {
            transform: translateY(-100%);
            transition: transform 0.64s var(--ease-spring);
        }

        .curtain-label {
            font-family: var(--font-mono);
            font-size: 12px;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: var(--surface-paper);
            opacity: 0;
            transform: translateY(10px);
            transition: opacity 0.28s ease 0.2s, transform 0.38s var(--ease-spring) 0.2s;
            display: inline-flex;
            align-items: center;
            gap: 10px;
        }

        .curtain-layer-ink.is-covering .curtain-label {
            opacity: 0.92;
            transform: translateY(0);
        }

        /* ----------------------------------------
         * VIEW 3: Simulated /director Workspace
         * ---------------------------------------- */
        .director-view {
            width: 100%;
            max-width: 720px;
            background-color: var(--surface-paper);
            border: 1px solid var(--border-hairline);
            border-radius: 14px;
            padding: clamp(28px, 5vw, 48px);
            box-shadow: 0 2px 16px rgba(20, 20, 19, 0.03);
            opacity: 0;
            transform: translateY(18px);
            pointer-events: none;
            position: absolute;
            transition:
                opacity 0.56s var(--ease-spring),
                transform 0.68s var(--ease-spring);
        }

        .director-view.is-active {
            position: relative;
            opacity: 1;
            transform: translateY(0);
            pointer-events: auto;
        }

        .url-pill {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 5px 12px;
            border: 1px solid var(--border-hairline);
            background-color: var(--bg-stone);
            border-radius: 999px;
            font-family: var(--font-mono);
            font-size: 12px;
            color: var(--ink-obsidian);
            margin-bottom: 24px;
        }

        .director-title {
            font-size: clamp(28px, 4.5vw, 36px);
            font-weight: 600;
            letter-spacing: -0.03em;
            line-height: 1.15;
            margin-bottom: 12px;
        }

        .director-subtitle {
            font-size: 15px;
            line-height: 1.6;
            color: var(--ink-muted);
            max-width: 540px;
            margin-bottom: 34px;
        }

        .session-meta-list {
            border-top: 1px solid var(--border-hairline);
            margin-bottom: 32px;
        }

        .session-meta-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 15px 0;
            border-bottom: 1px solid var(--border-hairline);
            font-size: 14px;
            gap: 16px;
        }

        .session-meta-label {
            color: var(--ink-muted);
        }

        .session-meta-value {
            font-family: var(--font-mono);
            font-size: 12px;
            color: var(--ink-obsidian);
            font-weight: 500;
            letter-spacing: 0.04em;
        }

        .session-meta-value.is-emerald {
            color: var(--accent-emerald);
            display: inline-flex;
            align-items: center;
            gap: 6px;
            text-transform: uppercase;
        }

        .director-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 16px;
        }

        .session-note {
            font-family: var(--font-mono);
            font-size: 11px;
            color: var(--ink-muted);
        }

        @media (max-width: 480px) {
            .secret-modal {
                padding: 30px 20px 24px;
            }
            .modal-actions {
                flex-direction: column-reverse;
            }
            .modal-actions .btn {
                width: 100%;
            }
            .session-pass-slip {
                flex-direction: column;
                align-items: flex-start;
            }
            .stamp-verified {
                top: 16px;
                right: 16px;
                font-size: 9px;
                padding: 4px 8px;
            }
        }
    </style>
</head>
<body>
    <div class="page-bg" aria-hidden="true"></div>

    <!-- 1. Minimal Editorial Header -->
    <header class="site-header">
        <div class="brand">
            <span class="brand-dot" aria-hidden="true"></span>
            <span>AI Virtual Office</span>
        </div>
        <div class="clock-pill" id="wib-clock" aria-label="Waktu Indonesia Barat">
            WIB --:--:--
        </div>
    </header>

    <!-- Main Stage -->
    <main class="stage">
        <!-- 2. Initial Post-Login Card -->
        <section class="post-login-card" id="post-login-card" aria-labelledby="login-ok-title">
            <div class="status-pill">
                <span class="dot-emerald" aria-hidden="true"></span>
                <span>Login berhasil</span>
            </div>
            <h1 class="card-title" id="login-ok-title">Sesi akun aktif</h1>
            <p class="card-desc">
                Autentikasi awal selesai. Lanjutkan dengan memasukkan kode akses satu kali untuk membuka ruang kerja <strong>/director</strong>.
            </p>
            <div class="meta-hairline">
                <span>Ruang Tujuan</span>
                <strong>/director</strong>
            </div>
            <button type="button" class="btn btn-primary" id="btn-open-gate">
                Masukkan Kode Akses Director
            </button>
        </section>

        <!-- 8. Simulated /director Workspace -->
        <section class="director-view" id="director-view" aria-labelledby="director-heading">
            <div class="url-pill">
                <span class="dot-emerald" aria-hidden="true"></span>
                <span>/director</span>
            </div>
            <h1 class="director-title" id="director-heading">Selamat datang, Director.</h1>
            <p class="director-subtitle">
                Kode sesi Anda telah terverifikasi. Ruang kerja, orkestrasi agen, dan ringkasan rapat siap diakses.
            </p>

            <div class="session-meta-list" role="list">
                <div class="session-meta-row" role="listitem">
                    <span class="session-meta-label">Status Otorisasi</span>
                    <span class="session-meta-value is-emerald">
                        <span class="dot-emerald" aria-hidden="true"></span>
                        Terverifikasi
                    </span>
                </div>
                <div class="session-meta-row" role="listitem">
                    <span class="session-meta-label">Kode Sesi Aktif</span>
                    <span class="session-meta-value" id="director-active-code">------</span>
                </div>
                <div class="session-meta-row" role="listitem">
                    <span class="session-meta-label">Waktu Verifikasi</span>
                    <span class="session-meta-value" id="director-timestamp">--:-- WIB</span>
                </div>
            </div>

            <div class="director-footer">
                <span class="session-note">Sesi simulasi · AI Virtual Office</span>
                <button type="button" class="btn btn-secondary" id="btn-replay">
                    Ulangi Simulasi
                </button>
            </div>
        </section>
    </main>

    <!-- Backdrop Blur + Secret Code Modal + Floating Session Pass Slip -->
    <div class="modal-scrim" id="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-describedby="modal-subtitle">
        <div class="secret-modal" id="secret-modal">
            <!-- 5. Subtle 1-Minute Hairline Progress Bar on Top Edge -->
            <div class="modal-progress-track" aria-hidden="true">
                <div class="modal-progress-fill" id="progress-fill"></div>
            </div>

            <!-- Tactile Verified Stamp -->
            <div class="stamp-verified" aria-hidden="true">Terverifikasi</div>

            <div class="modal-header">
                <div class="modal-top-meta">
                    <div class="modal-eyebrow">
                        <span class="brand-dot" aria-hidden="true"></span>
                        <span>Akses Terbatas</span>
                    </div>
                    <span class="timer-label" id="timer-label" aria-live="off">01:00</span>
                </div>
                <h2 class="modal-title" id="modal-title">Kode Akses Director</h2>
                <p class="modal-subtitle" id="modal-subtitle">
                    Masukkan 6 karakter kode sesi untuk melanjutkan ke /director.
                </p>
            </div>

            <form id="secret-form" method="POST" action="/director/access/confirm" novalidate>@csrf<input type="hidden" name="code" id="submitted-code">
                <!-- 6. Six Tactile Single-Character Input Slots -->
                <div class="code-grid" id="code-grid" role="group" aria-label="6 karakter kode akses director">
                    <div class="code-slot-wrap">
                        <input type="text" class="code-slot" style="--i:0" maxlength="1" inputmode="text" autocomplete="one-time-code" aria-label="Karakter 1" data-index="0">
                        <span class="slot-ink" aria-hidden="true"></span>
                    </div>
                    <div class="code-slot-wrap">
                        <input type="text" class="code-slot" style="--i:1" maxlength="1" inputmode="text" autocomplete="off" aria-label="Karakter 2" data-index="1">
                        <span class="slot-ink" aria-hidden="true"></span>
                    </div>
                    <div class="code-slot-wrap">
                        <input type="text" class="code-slot" style="--i:2" maxlength="1" inputmode="text" autocomplete="off" aria-label="Karakter 3" data-index="2">
                        <span class="slot-ink" aria-hidden="true"></span>
                    </div>
                    <div class="code-slot-wrap">
                        <input type="text" class="code-slot" style="--i:3" maxlength="1" inputmode="text" autocomplete="off" aria-label="Karakter 4" data-index="3">
                        <span class="slot-ink" aria-hidden="true"></span>
                    </div>
                    <div class="code-slot-wrap">
                        <input type="text" class="code-slot" style="--i:4" maxlength="1" inputmode="text" autocomplete="off" aria-label="Karakter 5" data-index="4">
                        <span class="slot-ink" aria-hidden="true"></span>
                    </div>
                    <div class="code-slot-wrap">
                        <input type="text" class="code-slot" style="--i:5" maxlength="1" inputmode="text" autocomplete="off" aria-label="Karakter 6" data-index="5">
                        <span class="slot-ink" aria-hidden="true"></span>
                    </div>
                </div>

                <div class="modal-feedback-row">
                    <span class="feedback-msg" id="feedback-msg">Berlaku selama 1 menit sejak diterbitkan.</span>
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-secondary" id="btn-cancel">
                        Batal
                    </button>
                    <button type="submit" class="btn btn-primary" id="btn-submit">
                        Verifikasi &amp; Masuk
                    </button>
                </div>
            </form>
        </div>

        <!-- 4. Unobtrusive Floating Session Pass Slip -->
        <aside class="session-pass-slip" id="session-pass-slip" aria-label="Kode sesi sementara">
            <div class="slip-left">
                <span class="slip-label">Kode Sesi Sementara</span>
                <span class="slip-code" id="slip-code">••••••</span>
            </div>
            <div class="slip-actions">
                <button type="button" class="btn-ghost" id="btn-toggle-visibility">Sembunyikan</button>
                <button type="button" class="btn-ghost" id="btn-copy-code">Salin</button>
                <button type="button" class="btn-ghost" id="btn-paste-slots">Tempel</button>
                <button type="button" class="btn-ghost" id="btn-regenerate">Buat kode baru</button>
                <span class="slip-toast" id="slip-toast" role="status" aria-live="polite">Tersalin</span>
            </div>
        </aside>
    </div>

    <!-- Multi-Layer Editorial Curtain Wipe -->
    <div class="curtain-layer curtain-layer-accent" id="curtain-accent" aria-hidden="true"></div>
    <div class="curtain-layer curtain-layer-ink" id="curtain-ink" aria-hidden="true">
        <div class="curtain-label">
            <span class="brand-dot" aria-hidden="true"></span>
            <span>Membuka /director</span>
        </div>
    </div>

    <script>
        (function () {
            'use strict';

            // Unambiguous uppercase alphanumeric charset (excludes 0, O, 1, I)
            const SERVER_ACCESS_CODE = @json($accessCode); const SERVER_EXPIRES_AT = @json($expiresAt * 1000); const SERVER_CODE_ERROR = @json($errors->first('code')); const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            const CODE_LENGTH = 6;
            const SESSION_DURATION_SEC = 60; // 1 minute

            // DOM Elements
            const wibClock = document.getElementById('wib-clock');
            const postLoginCard = document.getElementById('post-login-card');
            const directorView = document.getElementById('director-view');
            const btnOpenGate = document.getElementById('btn-open-gate');
            const btnReplay = document.getElementById('btn-replay');

            const modalScrim = document.getElementById('modal-scrim');
            const secretModal = document.getElementById('secret-modal');
            const secretForm = document.getElementById('secret-form');
            const progressFill = document.getElementById('progress-fill');
            const timerLabel = document.getElementById('timer-label');
            const codeGrid = document.getElementById('code-grid');
            const slots = Array.from(document.querySelectorAll('.code-slot'));
            const feedbackMsg = document.getElementById('feedback-msg');
            const btnCancel = document.getElementById('btn-cancel');
            const btnSubmit = document.getElementById('btn-submit');

            const slipCode = document.getElementById('slip-code');
            const btnToggleVis = document.getElementById('btn-toggle-visibility');
            const btnCopyCode = document.getElementById('btn-copy-code');
            const btnPasteSlots = document.getElementById('btn-paste-slots');
            const btnRegenerate = document.getElementById('btn-regenerate');
            const slipToast = document.getElementById('slip-toast');

            const curtainAccent = document.getElementById('curtain-accent');
            const curtainInk = document.getElementById('curtain-ink');
            const directorActiveCode = document.getElementById('director-active-code');
            const directorTimestamp = document.getElementById('director-timestamp');

            // State
            let activeSecretCode = SERVER_ACCESS_CODE;
            let isCodeVisible = true;
            let isExpired = false;
            let isTransitioning = false;
            let expiresAt = 0;
            let timerInterval = null;
            let scrambleInterval = null;

            // 1. Quiet Real-Time Jakarta WIB Clock (Asia/Jakarta)
            function updateWibClock() {
                try {
                    const fmt = new Intl.DateTimeFormat('id-ID', {
                        timeZone: 'Asia/Jakarta',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                        hour12: false
                    });
                    wibClock.textContent = 'WIB ' + fmt.format(new Date()).replace(/\./g, ':');
                } catch (e) {
                    wibClock.textContent = 'WIB';
                }
            }
            updateWibClock();
            setInterval(updateWibClock, 1000);

            function getShortWibTime() {
                try {
                    const fmt = new Intl.DateTimeFormat('id-ID', {
                        timeZone: 'Asia/Jakarta',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                        hour12: false
                    });
                    return fmt.format(new Date()).replace(/\./g, ':') + ' WIB';
                } catch (e) {
                    return 'sekarang';
                }
            }

            // Laravel issues the confirmation code in the authenticated session.
            function getServerAccessCode() {
                const values = SERVER_ACCESS_CODE.split('');
                if (values.length !== CODE_LENGTH) {
                    throw new Error('Invalid server-issued access code.');
                } else {
                    for (let i = 0; i < CODE_LENGTH; i++) {
                        if (!values[i]) {
                            throw new Error('Invalid server-issued access code.');
                        }
                    }
                }
                let result = '';
                for (let i = 0; i < CODE_LENGTH; i++) {
                    result += values[i];
                }
                return result;
            }

            // Crisp cipher-scramble reveal animation
            function scrambleReveal(targetCode) {
                clearInterval(scrambleInterval);
                if (!isCodeVisible) {
                    slipCode.textContent = '••••••';
                    slipCode.classList.add('is-masked');
                    return;
                }
                slipCode.classList.remove('is-masked');
                let frame = 0;
                const totalFrames = 14;

                scrambleInterval = setInterval(() => {
                    frame++;
                    let output = '';
                    for (let i = 0; i < CODE_LENGTH; i++) {
                        const revealThreshold = (i + 1) * (totalFrames / CODE_LENGTH);
                        if (frame >= revealThreshold) {
                            output += targetCode[i];
                        } else {
                            output += CHARSET[Math.floor(Math.random() * CHARSET.length)];
                        }
                    }
                    slipCode.textContent = output;
                    if (frame >= totalFrames) {
                        clearInterval(scrambleInterval);
                        slipCode.textContent = targetCode;
                    }
                }, 32);
            }

            // 5. Real-Time 1-Minute Hairline Progress Timer
            function stopTimer() {
                clearInterval(timerInterval);
                timerInterval = null;
            }

            function formatMMSS(sec) {
                const clamped = Math.max(0, Math.ceil(sec));
                const m = Math.floor(clamped / 60);
                const s = clamped % 60;
                return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
            }

            function startTimer() {
                stopTimer();
                isExpired = false;
                secretModal.classList.remove('is-warning', 'is-expired');
                expiresAt = SERVER_EXPIRES_AT;
                const remainingMs = Math.max(0, expiresAt - Date.now());
                progressFill.style.transform = 'scaleX(' + (remainingMs / (SESSION_DURATION_SEC * 1000)).toFixed(4) + ')';
                timerLabel.textContent = formatMMSS(remainingMs / 1000);
                btnSubmit.textContent = 'Verifikasi & Masuk';
                btnSubmit.type = 'submit';
                btnPasteSlots.disabled = false;
                btnCopyCode.disabled = false;
                if (remainingMs <= 0) {
                    handleExpired();
                    return;
                }

                timerInterval = setInterval(() => {
                    const remainingMs = Math.max(0, expiresAt - Date.now());
                    const remainingSec = remainingMs / 1000;
                    const ratio = remainingMs / (SESSION_DURATION_SEC * 1000);

                    progressFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
                    timerLabel.textContent = formatMMSS(remainingSec);

                    if (remainingSec <= 15 && remainingSec > 0) {
                        secretModal.classList.add('is-warning');
                    }

                    if (remainingMs <= 0) {
                        handleExpired();
                    }
                }, 120);
            }

            function handleExpired() {
                stopTimer();
                isExpired = true;
                secretModal.classList.remove('is-warning');
                secretModal.classList.add('is-expired');
                progressFill.style.transform = 'scaleX(0)';
                timerLabel.textContent = '00:00';

                slots.forEach((slot) => {
                    slot.disabled = true;
                });
                btnPasteSlots.disabled = true;
                btnCopyCode.disabled = true;

                feedbackMsg.className = 'feedback-msg is-error';
                feedbackMsg.textContent = 'Kode kedaluwarsa. Muat ulang sesi untuk kode baru.';
                btnSubmit.textContent = 'Buat kode baru';
                btnSubmit.type = 'button';
            }

            function resetSlots(clearValues) {
                codeGrid.classList.remove('is-error', 'is-shaking', 'is-verified');
                secretModal.classList.remove('is-verified');
                feedbackMsg.className = 'feedback-msg';
                feedbackMsg.textContent = 'Kode berlaku selama 1 menit sejak diterbitkan.';
                btnSubmit.disabled = false;
                btnCancel.disabled = false;

                slots.forEach((slot) => {
                    slot.disabled = false;
                    if (clearValues) {
                        slot.value = '';
                        slot.classList.remove('has-value', 'is-popping');
                    }
                });
            }

            function issueNewCode(focusFirst) {
                activeSecretCode = getServerAccessCode();
                resetSlots(true);
                startTimer();
                scrambleReveal(activeSecretCode);
                if (focusFirst) {
                    setTimeout(() => slots[0].focus(), 80);
                }
            }

            function showSlipToast(text) {
                slipToast.textContent = text;
                slipToast.classList.add('is-visible');
                setTimeout(() => {
                    slipToast.classList.remove('is-visible');
                }, 1400);
            }

            // Copy using fallback execCommand for iframe compatibility
            function copyActiveCode() {
                if (isExpired || !activeSecretCode) return;
                const textarea = document.createElement('textarea');
                textarea.value = activeSecretCode;
                textarea.setAttribute('readonly', '');
                textarea.style.position = 'fixed';
                textarea.style.left = '-9999px';
                document.body.appendChild(textarea);
                textarea.select();
                try {
                    document.execCommand('copy');
                    showSlipToast('Tersalin');
                } catch (e) {
                    showSlipToast('Gagal');
                }
                document.body.removeChild(textarea);
            }

            function pasteCodeIntoSlots(text) {
                if (isExpired || isTransitioning) return;
                const cleaned = (text || '')
                    .replace(/[^a-zA-Z0-9]/g, '')
                    .toUpperCase()
                    .slice(0, CODE_LENGTH);

                if (!cleaned) return;

                cleaned.split('').forEach((char, idx) => {
                    if (slots[idx]) {
                        slots[idx].value = char;
                        slots[idx].classList.add('has-value');
                        slots[idx].classList.remove('is-popping');
                        void slots[idx].offsetWidth;
                        slots[idx].classList.add('is-popping');
                    }
                });

                codeGrid.classList.remove('is-error');
                feedbackMsg.className = 'feedback-msg';
                feedbackMsg.textContent = 'Berlaku selama 1 menit sejak diterbitkan.';

                const focusIdx = Math.min(cleaned.length - 1, CODE_LENGTH - 1);
                slots[focusIdx].focus();
            }

            function openGate() {
                if (isTransitioning) return;
                issueNewCode(false);
                modalScrim.classList.remove('is-exiting');
                modalScrim.classList.add('is-open');
                setTimeout(() => {
                    slots[0].focus();
                }, 280);
            }

            function closeGate() {
                if (isTransitioning) return;
                stopTimer();
                modalScrim.classList.remove('is-open');
                modalScrim.classList.add('is-exiting');
                setTimeout(() => {
                    modalScrim.classList.remove('is-exiting');
                }, 500);
            }

            // 7. Invalid Code Feedback
            function handleInvalidCode() {
                codeGrid.classList.remove('is-shaking');
                void codeGrid.offsetWidth;
                codeGrid.classList.add('is-error', 'is-shaking');
                feedbackMsg.className = 'feedback-msg is-error';
                feedbackMsg.textContent = 'Kode tidak sesuai. Silakan periksa kembali.';

                setTimeout(() => {
                    if (isExpired) return;
                    slots.forEach((slot) => {
                        slot.value = '';
                        slot.classList.remove('has-value');
                    });
                    codeGrid.classList.remove('is-error', 'is-shaking');
                    slots[0].focus();
                }, 620);
            }

            // 8. Valid Code Sequence -> Emerald Sweep -> Stamp -> Fold-out -> Multi-Layer Curtain Wipe -> /director
            function handleValidCode() {
                isTransitioning = true;
                stopTimer();
                btnSubmit.disabled = true;
                btnCancel.disabled = true;
                btnPasteSlots.disabled = true;
                btnRegenerate.disabled = true;
                slots.forEach((slot) => {
                    slot.disabled = true;
                });

                const verifiedTime = getShortWibTime();
                directorActiveCode.textContent = activeSecretCode;
                directorTimestamp.textContent = verifiedTime;

                // Emerald sweep across slots & tactile stamp
                codeGrid.classList.remove('is-error', 'is-shaking');
                codeGrid.classList.add('is-verified');
                secretModal.classList.remove('is-warning', 'is-expired');
                secretModal.classList.add('is-verified');
                feedbackMsg.className = 'feedback-msg is-success';
                feedbackMsg.textContent = 'Kode diterima. Mengalihkan ke /director...';

                // Exit modal fold-out
                setTimeout(() => {
                    modalScrim.classList.remove('is-open');
                    modalScrim.classList.add('is-exiting');
                }, 760);

                // Multi-layer editorial curtain covers viewport
                setTimeout(() => {
                    curtainAccent.classList.remove('is-revealing');
                    curtainInk.classList.remove('is-revealing');
                    curtainAccent.classList.add('is-covering');
                    curtainInk.classList.add('is-covering');
                }, 980);

                // Keep the simulated workspace hidden while Laravel confirms the session.
                setTimeout(() => {
                    modalScrim.classList.remove('is-exiting');
                }, 1540);

                setTimeout(() => {
                    document.getElementById('submitted-code').value = activeSecretCode;
                    HTMLFormElement.prototype.submit.call(secretForm);
                }, 3000);
            }

            // Input slot listeners
            slots.forEach((slot, idx) => {
                slot.addEventListener('input', (e) => {
                    if (isExpired || isTransitioning) {
                        e.target.value = '';
                        return;
                    }
                    const cleaned = e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
                    if (!cleaned) {
                        e.target.value = '';
                        e.target.classList.remove('has-value');
                        return;
                    }

                    e.target.value = cleaned.slice(-1);
                    e.target.classList.add('has-value');
                    e.target.classList.remove('is-popping');
                    void e.target.offsetWidth;
                    e.target.classList.add('is-popping');

                    if (codeGrid.classList.contains('is-error')) {
                        codeGrid.classList.remove('is-error');
                        feedbackMsg.className = 'feedback-msg';
                        feedbackMsg.textContent = 'Berlaku selama 1 menit sejak diterbitkan.';
                    }

                    if (idx < slots.length - 1) {
                        slots[idx + 1].focus();
                    }
                });

                slot.addEventListener('keydown', (e) => {
                    if (e.key === 'Backspace') {
                        if (!slot.value && idx > 0) {
                            slots[idx - 1].focus();
                            slots[idx - 1].value = '';
                            slots[idx - 1].classList.remove('has-value');
                            e.preventDefault();
                        } else {
                            slot.classList.remove('has-value');
                        }
                    } else if (e.key === 'ArrowLeft' && idx > 0) {
                        slots[idx - 1].focus();
                        e.preventDefault();
                    } else if (e.key === 'ArrowRight' && idx < slots.length - 1) {
                        slots[idx + 1].focus();
                        e.preventDefault();
                    } else if (e.key === 'Escape') {
                        closeGate();
                    }
                });

                slot.addEventListener('paste', (e) => {
                    e.preventDefault();
                    const text = (e.clipboardData || window.clipboardData).getData('text');
                    pasteCodeIntoSlots(text);
                });
            });

            // Primary action button (Submit OR Regenerate when expired)
            btnSubmit.addEventListener('click', (e) => {
                if (isExpired) {
                    e.preventDefault();
                    window.location.reload();
                }
            });

            secretForm.addEventListener('submit', (e) => {
                e.preventDefault();
                if (isTransitioning || isExpired) return;

                const entered = slots.map((s) => s.value.trim().toUpperCase()).join('');
                if (entered.length < CODE_LENGTH) {
                    feedbackMsg.className = 'feedback-msg is-error';
                    feedbackMsg.textContent = 'Lengkapi 6 karakter kode terlebih dahulu.';
                    const firstEmpty = slots.find((s) => !s.value);
                    if (firstEmpty) firstEmpty.focus();
                    return;
                }

                if (entered === activeSecretCode) {
                    handleValidCode();
                } else {
                    handleInvalidCode();
                }
            });

            // Slip Controls
            btnToggleVis.addEventListener('click', () => {
                isCodeVisible = !isCodeVisible;
                btnToggleVis.textContent = isCodeVisible ? 'Sembunyikan' : 'Tampilkan';
                if (isCodeVisible) {
                    scrambleReveal(activeSecretCode);
                } else {
                    clearInterval(scrambleInterval);
                    slipCode.textContent = '••••••';
                    slipCode.classList.add('is-masked');
                }
            });

            btnCopyCode.addEventListener('click', copyActiveCode);

            btnPasteSlots.addEventListener('click', () => {
                pasteCodeIntoSlots(activeSecretCode);
            });

            btnRegenerate.addEventListener('click', () => {
                if (isTransitioning) return;
                secretForm.action = '/director/access/regenerate';
                HTMLFormElement.prototype.submit.call(secretForm);
            });

            // Open / Close / Scrim
            btnOpenGate.addEventListener('click', openGate);
            btnCancel.addEventListener('click', closeGate);
            modalScrim.addEventListener('click', (e) => {
                if (e.target === modalScrim && !isTransitioning) {
                    closeGate();
                }
            });

            if (SERVER_CODE_ERROR) {
                openGate();
                feedbackMsg.className = 'feedback-msg is-error';
                feedbackMsg.textContent = SERVER_CODE_ERROR;
            }

            // Replay Simulation from /director back to initial card
            btnReplay.addEventListener('click', () => {
                if (isTransitioning) return;
                isTransitioning = true;

                curtainAccent.classList.remove('is-revealing');
                curtainInk.classList.remove('is-revealing');
                curtainAccent.classList.add('is-covering');
                curtainInk.classList.add('is-covering');

                setTimeout(() => {
                    directorView.classList.remove('is-active');
                    postLoginCard.classList.remove('is-hidden');
                    resetSlots(true);
                }, 560);

                setTimeout(() => {
                    curtainAccent.classList.remove('is-covering');
                    curtainInk.classList.remove('is-covering');
                    curtainAccent.classList.add('is-revealing');
                    curtainInk.classList.add('is-revealing');
                }, 740);

                setTimeout(() => {
                    curtainAccent.classList.remove('is-revealing');
                    curtainInk.classList.remove('is-revealing');
                    isTransitioning = false;
                }, 1480);
            });
        })();
    </script>
</body>
</html>