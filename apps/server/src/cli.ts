/* v8 ignore file -- điểm vào của lệnh vận hành; logic ở cli/commands.ts có test. */
import { runCli } from './cli/commands.js';

runCli(process.argv.slice(2), {
  env: process.env,
  out: (line) => console.log(line),
  err: (line) => console.error(line),
}).then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(`Lỗi: ${(error as Error).message}`);
    process.exit(1);
  },
);
