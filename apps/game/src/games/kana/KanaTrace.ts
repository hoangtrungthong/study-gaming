import type { KanaStrokes } from '@study/content';
import { TraceGame } from '../trace/TraceGame';

export type { StrokeResult } from '../trace/TraceGame';

/** Luật Vẽ Kana (J1): luật tô chung `TraceGame` trên chữ kana. */
export class KanaTrace extends TraceGame<KanaStrokes> {}
