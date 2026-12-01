import { execFile } from 'node:child_process'

export const WISPR_PROCESS = 'Wispr Flow.exe'

export type ListProcesses = () => Promise<string>

export const listWindowsProcesses: ListProcesses = () =>
  new Promise((resolve) => {
    execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5_000 }, (error, stdout) => resolve(error ? '' : stdout))
  })

export function hasProcess(tasklistCsv: string, imageName: string): boolean {
  const wanted = `"${imageName.toLowerCase()}"`
  return tasklistCsv.split(/\r?\n/).some((line) => line.toLowerCase().startsWith(wanted))
}

export async function isWisprFlowRunning(list: ListProcesses = listWindowsProcesses): Promise<boolean> {
  return hasProcess(await list(), WISPR_PROCESS)
}
