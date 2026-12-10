export declare const DEFAULT_DIST_AUDIO: string;
export declare const DEFAULT_PACK_AUDIO: string;
export declare function splitAudioPack(dirs: { distAudio: string; packAudio: string; requireAudio?: boolean }): {
  code: 0 | 1 | 2;
  message: string;
  moved: string[];
};
