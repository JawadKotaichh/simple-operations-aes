import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

// Keep the collector running between samples so process launch is outside the
// measured operation. CDP provides the PIDs for this browser session only.
export async function openWindowsBrowserMemory(browser) {
  if (process.platform !== 'win32') throw new Error('Native memory collection requires Windows.');
  const session = await browser.newBrowserCDPSession();
  const command = `
$ProgressPreference = 'SilentlyContinue'
while ($line = [Console]::ReadLine()) {
  [long]$working = 0
  [long]$private = 0
  $count = 0
  foreach ($processId in $line.Split(',')) {
    try { $browserProcess = [System.Diagnostics.Process]::GetProcessById([int]$processId) }
    catch { continue }
    try {
      $working += $browserProcess.WorkingSet64
      $private += $browserProcess.PrivateMemorySize64
      $count++
    } finally { $browserProcess.Dispose() }
  }
  [Console]::WriteLine("{0},{1},{2}", $count, $working, $private)
}`;
  const encoded = Buffer.from(command, 'utf16le').toString('base64');
  const subprocess = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: subprocess.stdout });
  const replies = lines[Symbol.asyncIterator]();
  let launchError;
  subprocess.on('error', error => { launchError = error; lines.close(); });
  subprocess.stdin.on('error', error => { launchError = error; lines.close(); });
  let pids = [];
  return {
    async prepare() {
      const { processInfo } = await session.send('SystemInfo.getProcessInfo');
      pids = [...new Set(processInfo.map(info => info.id))];
      if (!pids.length) throw new Error('CDP reported no browser processes.');
      return pids.length;
    },
    async sample() {
      if (launchError) throw launchError;
      subprocess.stdin.write(pids.join(',') + '\n');
      const reply = await replies.next();
      if (reply.done) throw launchError || new Error('The Windows memory collector exited.');
      const [processCount, workingSetBytes, privateBytes] = reply.value.split(',').map(Number);
      if (processCount < 1 || !Number.isSafeInteger(workingSetBytes) || !Number.isSafeInteger(privateBytes)) {
        throw new Error('The Windows memory collector returned an invalid sample.');
      }
      return { processCount, workingSetBytes, privateBytes, sampledAt: Date.now() };
    },
    async close() {
      subprocess.stdin.end();
      lines.close();
      await session.detach();
    },
  };
}
