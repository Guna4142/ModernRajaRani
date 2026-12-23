// Original flat illustrations, drawn in code so they stay sharp at any size.
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { ArtKey } from '../../../shared/src/types';
import { ART_BG, C } from '../theme';

const SKIN = '#e0a878';
const INK = '#2a1620';

type Look = { robe: string; hair?: string; female?: boolean };
const LOOK: Record<ArtKey, Look> = {
  king: { robe: '#a8243f' }, queen: { robe: '#7b2fa8', female: true }, prince: { robe: '#2f5fd0' },
  princess: { robe: '#d1478f', female: true }, minister: { robe: '#e8dcc0' }, police: { robe: '#b59448' },
  thief: { robe: '#20202c' }, commander: { robe: '#4f7034' }, custom: { robe: '#6b55b0' },
};

function Headgear({ art }: { art: ArtKey }) {
  switch (art) {
    case 'king': return (<G>
      <Path d="M31 34 L27 12 L39 22 L50 6 L61 22 L73 12 L69 34 Z" fill={C.gold} stroke={INK} strokeWidth={1.2} />
      <Circle cx={50} cy={25} r={4} fill="#d6324f" /><Circle cx={38} cy={28} r={2.5} fill="#3aa0ff" /><Circle cx={62} cy={28} r={2.5} fill="#3aa0ff" />
    </G>);
    case 'queen': return (<G>
      <Path d="M32 33 Q35 18 41 25 Q45 10 50 8 Q55 10 59 25 Q65 18 68 33 Q50 26 32 33 Z" fill={C.gold} stroke={INK} strokeWidth={1.2} />
      <Circle cx={50} cy={18} r={3.5} fill="#36c5a8" /><Circle cx={50} cy={36} r={2.5} fill={C.gold} />
    </G>);
    case 'prince': return (<G>
      <Path d="M30 35 Q32 14 52 15 Q70 17 70 35 Q50 27 30 35 Z" fill="#f08a24" stroke={INK} strokeWidth={1.2} />
      <Path d="M50 20 Q58 2 66 6 Q58 10 54 21 Z" fill="#f7f0dd" /><Circle cx={50} cy={22} r={3.5} fill={C.gold} />
    </G>);
    case 'princess': return (<G>
      <Path d="M36 31 L40 20 L45 27 L50 16 L55 27 L60 20 L64 31 Q50 26 36 31 Z" fill={C.gold} stroke={INK} strokeWidth={1} />
      <Circle cx={30} cy={32} r={4} fill="#fff1f6" /><Circle cx={30} cy={32} r={1.6} fill={C.gold} />
    </G>);
    case 'minister': return (<G>
      <Path d="M29 36 Q26 14 50 13 Q74 14 71 36 Q50 27 29 36 Z" fill="#c8402f" stroke={INK} strokeWidth={1.2} />
      <Path d="M32 26 Q50 16 68 26 M31 31 Q50 21 69 31" stroke={C.gold} strokeWidth={1.6} fill="none" />
    </G>);
    case 'police': return (<G>
      <Path d="M29 32 Q30 15 50 15 Q70 15 71 32 Z" fill="#8f7232" stroke={INK} strokeWidth={1.2} />
      <Rect x={28} y={30} width={44} height={6} rx={2} fill={INK} /><Path d="M50 18 L53 23 L50 28 L47 23 Z" fill={C.gold} />
    </G>);
    case 'commander': return (<G>
      <Path d="M27 31 Q34 12 55 14 Q74 17 73 31 Z" fill="#2f4a1e" stroke={INK} strokeWidth={1.2} />
      <Rect x={28} y={29} width={44} height={6} rx={2} fill={C.maroon} /><Circle cx={50} cy={22} r={4.5} fill={C.gold} />
    </G>);
    case 'thief': return (<G>
      <Path d="M29 37 Q28 14 50 14 Q72 14 71 37 Q60 27 50 27 Q40 27 29 37 Z" fill="#14141d" />
      <Path d="M31 41 Q50 36 69 41 L68 50 Q59 54 52 47 L48 47 Q41 54 32 50 Z" fill="#0c0c12" />
      <Ellipse cx={42} cy={45} rx={4} ry={2.6} fill="#fff" /><Ellipse cx={58} cy={45} rx={4} ry={2.6} fill="#fff" />
      <Circle cx={43} cy={45} r={1.6} fill={INK} /><Circle cx={57} cy={45} r={1.6} fill={INK} />
    </G>);
    default: return <Path d="M50 9 L54 20 L66 20 L56 27 L60 38 L50 31 L40 38 L44 27 L34 20 L46 20 Z" fill={C.gold} />;
  }
}

export default function Art({ art, size = 100 }: { art: ArtKey; size?: number }) {
  const look = LOOK[art];
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={49} fill={ART_BG[art]} stroke={C.gold} strokeWidth={2} />
      {/* palace arch, or a throne back for the King */}
      <Path d="M18 88 L18 44 Q18 22 50 10 Q82 22 82 44 L82 88" fill="none" stroke={C.gold} strokeOpacity={0.3} strokeWidth={art === 'king' ? 7 : 2} />
      {look.female && <Path d="M29 44 Q27 24 50 24 Q73 24 71 44 L76 76 L24 76 Z" fill="#231019" />}
      <Path d="M20 92 Q23 68 50 66 Q77 68 80 92 Q66 99 50 99 Q34 99 20 92 Z" fill={look.robe} />
      <Path d="M39 68 Q50 82 61 68" stroke={C.gold} strokeWidth={2.5} fill="none" />
      <Rect x={44} y={58} width={12} height={12} fill={SKIN} />
      <Circle cx={50} cy={46} r={18} fill={SKIN} />
      {art !== 'thief' && (<G>
        <Circle cx={43} cy={45} r={2.2} fill={INK} /><Circle cx={57} cy={45} r={2.2} fill={INK} />
        <Path d="M38 40 Q43 37 47 40 M53 40 Q57 37 62 40" stroke={INK} strokeWidth={1.4} fill="none" />
      </G>)}
      <Path d="M44 56 Q50 60 56 56" stroke="#8c2f3a" strokeWidth={2} fill="none" />
      {art === 'king' && <Path d="M34 52 Q36 70 50 72 Q64 70 66 52 Q58 62 50 54 Q42 62 34 52 Z" fill="#2b1a14" />}
      {(art === 'police' || art === 'commander') && <Path d="M39 54 Q45 49 50 53 Q55 49 61 54 Q55 57 50 55 Q45 57 39 54 Z" fill={INK} />}
      {art === 'minister' && <Rect x={63} y={74} width={9} height={20} rx={3} fill="#f5e6b8" stroke={INK} strokeWidth={1} />}
      {art === 'police' && <Path d="M33 77 L40 80 L39 87 L33 90 L27 87 L26 80 Z" fill={C.gold} />}
      {art === 'commander' && <G><Circle cx={33} cy={80} r={3.5} fill={C.gold} /><Circle cx={42} cy={84} r={3.5} fill="#d6324f" /><Rect x={20} y={73} width={14} height={5} rx={2} fill={C.gold} /></G>}
      <Headgear art={art} />
    </Svg>
  );
}
