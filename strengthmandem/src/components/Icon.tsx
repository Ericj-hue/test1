import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

import { color } from '@/theme';

export type IconName =
  | 'overview' | 'analyze' | 'science' | 'performance' | 'profile' | 'plus' | 'chevron' | 'back' | 'close'
  | 'play' | 'pause' | 'step-back' | 'step-forward' | 'spark' | 'trash' | 'share' | 'check' | 'ruler'
  | 'target' | 'flask' | 'heart' | 'book' | 'calc' | 'video' | 'settings' | 'angle' | 'path' | 'flag' | 'camera' | 'import';

export function Icon({ name, size = 20, tint = color.textDim, strokeWidth = 1.7 }: { name: IconName; size?: number; tint?: string; strokeWidth?: number }) {
  const p = { stroke: tint, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {(() => {
        switch (name) {
          case 'overview':
            return (<><Rect x={3} y={3} width={7} height={9} rx={1.5} {...p} /><Rect x={14} y={3} width={7} height={5} rx={1.5} {...p} /><Rect x={14} y={12} width={7} height={9} rx={1.5} {...p} /><Rect x={3} y={16} width={7} height={5} rx={1.5} {...p} /></>);
          case 'analyze':
            return (<><Path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" {...p} /><Circle cx={12} cy={8} r={1.6} {...p} /><Polyline points="9,17 12,12 15,17" {...p} /><Line x1={12} y1={9.6} x2={12} y2={12} {...p} /></>);
          case 'science':
            return (<><Circle cx={12} cy={12} r={1.8} {...p} /><Path d="M12 3c4.5 0 6 4 6 9s-1.5 9-6 9-6-4-6-9 1.5-9 6-9z" {...p} transform="rotate(60 12 12)" /><Path d="M12 3c4.5 0 6 4 6 9s-1.5 9-6 9-6-4-6-9 1.5-9 6-9z" {...p} transform="rotate(-60 12 12)" /></>);
          case 'performance':
            return (<><Polyline points="3,17 9,11 13,14 21,6" {...p} /><Polyline points="16,6 21,6 21,11" {...p} /><Line x1={3} y1={21} x2={21} y2={21} {...p} /></>);
          case 'profile':
            return (<><Circle cx={12} cy={8} r={4} {...p} /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...p} /></>);
          case 'plus':
            return (<><Line x1={12} y1={5} x2={12} y2={19} {...p} /><Line x1={5} y1={12} x2={19} y2={12} {...p} /></>);
          case 'chevron':
            return <Polyline points="9,5 16,12 9,19" {...p} />;
          case 'back':
            return <Polyline points="15,5 8,12 15,19" {...p} />;
          case 'close':
            return (<><Line x1={6} y1={6} x2={18} y2={18} {...p} /><Line x1={18} y1={6} x2={6} y2={18} {...p} /></>);
          case 'play':
            return <Path d="M7 5l12 7-12 7z" {...p} fill={tint} />;
          case 'pause':
            return (<><Rect x={6} y={5} width={4} height={14} rx={1} fill={tint} /><Rect x={14} y={5} width={4} height={14} rx={1} fill={tint} /></>);
          case 'step-back':
            return (<><Line x1={6} y1={5} x2={6} y2={19} {...p} /><Path d="M18 5l-9 7 9 7z" {...p} /></>);
          case 'step-forward':
            return (<><Line x1={18} y1={5} x2={18} y2={19} {...p} /><Path d="M6 5l9 7-9 7z" {...p} /></>);
          case 'spark':
            return (<><Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" {...p} /><Path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" {...p} /></>);
          case 'trash':
            return (<><Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" {...p} /></>);
          case 'share':
            return (<><Path d="M12 3v12M7 8l5-5 5 5" {...p} /><Path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" {...p} /></>);
          case 'check':
            return <Polyline points="5,12 10,17 19,7" {...p} />;
          case 'ruler':
            return (<><Rect x={2.5} y={8} width={19} height={8} rx={1} {...p} /><Path d="M6 8v3M9.5 8v4M13 8v3M16.5 8v4" {...p} /></>);
          case 'target':
            return (<><Circle cx={12} cy={12} r={8} {...p} /><Circle cx={12} cy={12} r={3} {...p} /><Line x1={12} y1={1} x2={12} y2={5} {...p} /><Line x1={12} y1={19} x2={12} y2={23} {...p} /><Line x1={1} y1={12} x2={5} y2={12} {...p} /><Line x1={19} y1={12} x2={23} y2={12} {...p} /></>);
          case 'flask':
            return (<><Path d="M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" {...p} /><Line x1={7.5} y1={15} x2={16.5} y2={15} {...p} /></>);
          case 'heart':
            return <Polyline points="2,12 7,12 9,7 12,17 14,10 16,12 22,12" {...p} />;
          case 'book':
            return (<><Path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z" {...p} /><Path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z" {...p} /></>);
          case 'calc':
            return (<><Rect x={5} y={3} width={14} height={18} rx={2} {...p} /><Rect x={8} y={6} width={8} height={4} {...p} /><Path d="M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17.5h.01M12 17.5h.01M15.5 17.5h.01" {...p} strokeWidth={2.4} /></>);
          case 'video':
            return (<><Rect x={3} y={6} width={13} height={12} rx={2} {...p} /><Path d="M16 10l5-3v10l-5-3" {...p} /></>);
          case 'camera':
            return (<><Path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" {...p} /><Circle cx={12} cy={13.5} r={3.5} {...p} /></>);
          case 'import':
            return (<><Path d="M12 4v11M7 10l5 5 5-5" {...p} /><Line x1={5} y1={20} x2={19} y2={20} {...p} /></>);
          case 'settings':
            return (<><Circle cx={12} cy={12} r={3} {...p} /><Path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" {...p} /></>);
          case 'angle':
            return (<><Polyline points="20,19 4,19 15,6" {...p} /><Path d="M9 19a5 5 0 0 0-1.5-3.6" {...p} /></>);
          case 'path':
            return (<><Circle cx={6} cy={19} r={2} {...p} /><Circle cx={18} cy={5} r={2} {...p} /><Path d="M7.5 17.5C10 14 9 10 12 9s4-2 4.5-2.5" {...p} strokeDasharray="2 2.5" /></>);
          case 'flag':
            return (<><Line x1={5} y1={3} x2={5} y2={21} {...p} /><Path d="M5 4h12l-2.5 4L17 12H5" {...p} /></>);
        }
      })()}
    </Svg>
  );
}
