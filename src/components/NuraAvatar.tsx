import type {AvatarExpression, AvatarState, AvatarStyle} from '../lib/types';

interface NuraAvatarProps {
  style: AvatarStyle;
  state: AvatarState;
  expression: AvatarExpression;
  size?: number;
  audioLevel?: number;
}

export function NuraAvatar({style, state, expression, size = 112, audioLevel = 0}: NuraAvatarProps) {
  const boost = Math.min(0.28, audioLevel * 0.35);
  const scaleStyle = {transform: `scale(${1 + boost})`};

  const palette =
    style === 'aurora'
      ? {primary: '#06B6D4', secondary: '#38BDF8', core: '#E0F2FE'}
      : style === 'prism'
        ? {primary: '#3B82F6', secondary: '#22D3EE', core: '#EFF6FF'}
        : style === 'minimal'
          ? {primary: '#60A5FA', secondary: '#67E8F9', core: '#F0F9FF'}
          : {primary: '#2563EB', secondary: '#06B6D4', core: '#E0F2FE'};

  const spinClass = state === 'thinking' ? 'anim-nura-spin-fast' : 'anim-nura-spin-slow';
  const revClass = state === 'speaking' || state === 'listening' ? 'anim-nura-spin-rev' : '';

  const eyeY = expression === 'curious' ? -2 : expression === 'focused' ? 1 : 0;
  const mouthPath =
    expression === 'happy'
      ? 'M -10 10 Q 0 18 10 10'
      : expression === 'curious'
        ? 'M -6 12 Q 0 14 6 10'
        : expression === 'focused'
          ? 'M -8 12 L 8 12'
          : 'M -8 12 Q 0 15 8 12';

  const leftEyeHeight = state === 'speaking' ? 7 : expression === 'happy' ? 4 : expression === 'focused' ? 3.5 : 5.5;
  const rightEyeHeight = expression === 'curious' ? 7 : leftEyeHeight;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${state === 'idle' ? 'anim-nura-float' : ''}`}
      style={{width: size, height: size}}
      aria-label={`Nura AI avatar (${style}, ${state})`}
    >
      {/* Subtle aura halo reacting to voice/speaking */}
      <div
        className={`absolute inset-2 rounded-full transition-transform duration-150 ${state === 'listening' || state === 'speaking' ? 'anim-nura-ring' : ''}`}
        style={{
          background: `radial-gradient(circle, ${palette.secondary}38 0%, ${palette.primary}14 55%, transparent 75%)`,
          ...scaleStyle,
        }}
      />

      <svg
        viewBox="0 0 160 160"
        className="relative w-full h-full transition-transform duration-150"
        style={scaleStyle}
      >
        <defs>
          <radialGradient id={`nura-core-${style}`} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor={palette.core} />
            <stop offset="48%" stopColor={palette.secondary} />
            <stop offset="100%" stopColor={palette.primary} />
          </radialGradient>
        </defs>

        {/* Outer orbital ring */}
        <g className={spinClass} style={{transformOrigin: '80px 80px'}}>
          {style === 'prism' ? (
            <polygon
              points="80,14 138,48 138,112 80,146 22,112 22,48"
              fill="none"
              stroke={palette.secondary}
              strokeWidth="2.5"
              strokeOpacity="0.65"
            />
          ) : style === 'minimal' ? (
            <circle
              cx="80"
              cy="80"
              r="62"
              fill="none"
              stroke={palette.secondary}
              strokeWidth="2"
              strokeDasharray="10 10"
              strokeOpacity="0.55"
            />
          ) : (
            <ellipse
              cx="80"
              cy="80"
              rx="64"
              ry="34"
              fill="none"
              stroke={palette.primary}
              strokeWidth="3.5"
              strokeOpacity="0.78"
            />
          )}
        </g>

        {/* Second counter-rotating ring */}
        <g className={revClass} style={{transformOrigin: '80px 80px'}}>
          {style === 'prism' ? (
            <polygon
              points="80,26 128,80 80,134 32,80"
              fill="none"
              stroke={palette.primary}
              strokeWidth="2.5"
              strokeOpacity="0.6"
            />
          ) : style === 'aurora' ? (
            <ellipse
              cx="80"
              cy="80"
              rx="58"
              ry="42"
              fill="none"
              stroke={palette.secondary}
              strokeWidth="3"
              transform="rotate(55 80 80)"
              strokeOpacity="0.68"
            />
          ) : style !== 'minimal' ? (
            <ellipse
              cx="80"
              cy="80"
              rx="60"
              ry="32"
              fill="none"
              stroke={palette.secondary}
              strokeWidth="3"
              transform="rotate(-58 80 80)"
              strokeOpacity="0.72"
            />
          ) : null}
        </g>

        {/* Central luminous sphere */}
        <circle cx="80" cy="80" r="36" fill={`url(#nura-core-${style})`} />

        {/* Inner minimalist face expressions */}
        <g transform={`translate(80, ${80 + eyeY})`}>
          <rect
            x="-15"
            y={-8 - leftEyeHeight / 2}
            width="6"
            height={leftEyeHeight}
            rx="3"
            fill="#060D1F"
            opacity="0.88"
          />
          <rect
            x="9"
            y={-8 - rightEyeHeight / 2}
            width="6"
            height={rightEyeHeight}
            rx="3"
            fill="#060D1F"
            opacity="0.88"
          />
          <path
            d={mouthPath}
            fill="none"
            stroke="#060D1F"
            strokeWidth={state === 'speaking' ? '3.4' : '2.6'}
            strokeLinecap="round"
            opacity="0.8"
          />
        </g>

        {/* Active thinking / listening waveform bar */}
        {(state === 'listening' || state === 'speaking') && (
          <g transform="translate(80, 134)">
            <rect x="-18" y="-3" width="5" height={6 + audioLevel * 12} rx="2.5" fill={palette.secondary} />
            <rect x="-8" y="-5" width="5" height={10 + audioLevel * 16} rx="2.5" fill={palette.primary} />
            <rect x="2" y="-4" width="5" height={8 + audioLevel * 14} rx="2.5" fill={palette.secondary} />
            <rect x="12" y="-2" width="5" height={4 + audioLevel * 10} rx="2.5" fill={palette.primary} />
          </g>
        )}
      </svg>
    </div>
  );
}
