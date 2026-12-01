export declare const DEFAULT_LIMIT_MB: number;
export declare function checkAppSize(
  args: string[],
  stat?: (path: string) => { size: number },
): { code: 0 | 1 | 2; message: string };
