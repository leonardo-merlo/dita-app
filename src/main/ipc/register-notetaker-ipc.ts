import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import type { NotetakerState } from '@shared/notes'
import type { NotetakerService } from '../notes/notetaker-service'

export interface NotetakerIpcDeps {
  notetaker: NotetakerService
  /** Opens (or focuses) the side window and starts a session when none is running. */
  start: () => Promise<NotetakerState>
  /** Hides the side window and brings the main window back on the Notetaker screen, leaving the recording running. */
  back: () => void
  log: (error: unknown) => void
}

export function registerNotetakerIpc(deps: NotetakerIpcDeps): void {
  ipcMain.handle(IPC.notesList, () => deps.notetaker.list())
  ipcMain.handle(IPC.notesGet, (_event, id: unknown) => deps.notetaker.get(id))
  ipcMain.handle(IPC.notesRename, (_event, id: unknown, title: unknown) => deps.notetaker.rename(id, title))
  ipcMain.handle(IPC.notesRemove, (_event, id: unknown) => deps.notetaker.remove(id))
  ipcMain.handle(IPC.notesSummarize, async (_event, id: unknown) => {
    try {
      return await deps.notetaker.summarize(id)
    } catch (error) {
      deps.log(error)
      throw error
    }
  })
  ipcMain.handle(IPC.notetakerStart, () => deps.start())
  ipcMain.handle(IPC.notetakerState, () => deps.notetaker.state())
  ipcMain.handle(IPC.notetakerPause, () => deps.notetaker.pause())
  ipcMain.handle(IPC.notetakerResume, () => deps.notetaker.resume())
  ipcMain.handle(IPC.notetakerStop, () => deps.notetaker.stop())
  ipcMain.on(IPC.notetakerBack, () => deps.back())
}
