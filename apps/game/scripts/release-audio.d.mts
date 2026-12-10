export interface ReleaseConfig {
  tag: string;
  asset: string;
  sha256: string;
}
export interface Result {
  code: 0 | 1 | 2;
  message: string;
}
export declare const DEFAULT_CONFIG: string;
export declare const DEFAULT_AUDIO_DIR: string;
export declare function readReleaseConfig(file?: string): Result & { config?: ReleaseConfig };
export declare function sha256File(file: string): string;
export declare function verifyAsset(file: string, config: ReleaseConfig): Result;
export declare function checkAudioDir(dir?: string): Result & { files?: string[] };
export declare function packAudio(
  tag: string,
  options?: { dir?: string; config?: string; outDir?: string; tar?: (args: string[]) => void },
): Result;
export declare function tarCommand(platform?: string, env?: Record<string, string | undefined>): string;
export declare function main(args: string[], options?: { config?: string }): Result & { output?: string };
