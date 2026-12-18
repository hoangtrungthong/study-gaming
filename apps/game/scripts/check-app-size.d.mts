export interface ZipEntry {
  name: string;
  compressed: number;
}
export declare const DEFAULT_LIMIT_MB: number;
export declare const PACK_LIMIT_MB: number;
export declare const INSTALL_TIME_LIMIT_MB: number;
export declare const BOARD_LIMIT_MB: number;
export declare function isBoardFile(name: string): boolean;
export declare function readZipEntries(fd: number): ZipEntry[];
export declare function checkAppSize(
  args: string[],
  listEntries?: (path: string) => ZipEntry[],
): { code: 0 | 1 | 2; message: string };
